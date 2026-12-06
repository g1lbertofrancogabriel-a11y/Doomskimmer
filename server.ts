import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type, createPartFromUri } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_DOC_CHARS = 120_000;
const INLINE_FILE_BYTE_LIMIT = 10 * 1024 * 1024; // 10 MB inlineData threshold; larger files use Gemini Files API
const MAX_FILE_BYTES = 28 * 1024 * 1024;

const ALLOWED_FILE_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

function getAiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please set it in Settings > Secrets."
    );
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  const ttsAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return { ai, ttsAi };
}

let cachedClients: { ai: GoogleGenAI; ttsAi: GoogleGenAI } | null = null;
function clients() {
  if (!cachedClients) {
    cachedClients = getAiClients();
  }
  return cachedClients;
}

function sanitizeDocInput(body: unknown): {
  title: string;
  tabTitle: string;
  content: string;
} {
  if (!body || typeof body !== "object") {
    throw new Error("Request body must be a JSON object.");
  }
  const record = body as Record<string, unknown>;
  const rawContent = typeof record.content === "string" ? record.content.trim() : "";
  if (!rawContent) {
    throw new Error("The selected document contains no readable text content.");
  }
  const title =
    typeof record.title === "string" && record.title.trim()
      ? record.title.trim().slice(0, 300)
      : "Untitled Document";
  const tabTitle =
    typeof record.tabTitle === "string" && record.tabTitle.trim()
      ? record.tabTitle.trim().slice(0, 200)
      : "Main Tab";

  return {
    title,
    tabTitle,
    content: rawContent.slice(0, MAX_DOC_CHARS),
  };
}

function safeWebUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

const VALID_VERDICTS = [
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "DISPUTED",
  "UNVERIFIABLE",
] as const;

function normalizeVerdict(raw: unknown): (typeof VALID_VERDICTS)[number] {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase().replace(/\s+/g, "_");
    if ((VALID_VERDICTS as readonly string[]).includes(upper)) {
      return upper as (typeof VALID_VERDICTS)[number];
    }
  }
  return "PARTIALLY_VERIFIED";
}

// ============================================================================
// API RESILIENCE CONFIGURATION
// Adjust retry limits, exponential backoff delays, and fallback models here.
// ============================================================================
const RETRY_CONFIG = {
  // Total attempts per model (1 initial + 3 retries => 2s, 4s, 8s delays)
  maxAttempts: 4,
  // Base delay in ms; multiplied by 2^(attempt - 1) => 2000ms, 4000ms, 8000ms
  baseDelayMs: 2000,
  // Random 0–500ms jitter added to each retry wait to prevent thundering herds
  maxJitterMs: 500,
};

// Ordered fallback chain: primary model first, faster secondary model next.
const MODEL_FALLBACK_CHAIN = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
] as const;

type ApiErrorType =
  | "CAPACITY"
  | "RATE_LIMIT"
  | "AUTH"
  | "INVALID_REQUEST"
  | "SERVER_ERROR";

class ResilientApiError extends Error {
  status: number;
  errorType: ApiErrorType;

  constructor(status: number, errorType: ApiErrorType, message: string) {
    super(message);
    this.status = status;
    this.errorType = errorType;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err: unknown): {
  status: number | null;
  isCapacity: boolean;
  isRateLimit: boolean;
  isAuth: boolean;
  rawMessage: string;
} {
  const errObj = err as { status?: unknown; code?: unknown; message?: unknown } | null;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === "string"
      ? errObj.message
      : String(err ?? "");

  let parsedCode: number | null =
    typeof errObj?.status === "number"
      ? errObj.status
      : typeof errObj?.code === "number"
      ? errObj.code
      : null;
  let parsedStatusText = "";

  // Detect embedded JSON error payloads from SDK (e.g. {"error":{"code":503,"status":"UNAVAILABLE",...}})
  try {
    const jsonStart = rawMessage.indexOf("{");
    if (jsonStart !== -1) {
      const candidate = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { code?: unknown; status?: unknown };
        code?: unknown;
        status?: unknown;
      };
      const code = candidate?.error?.code ?? candidate?.code;
      const statusText = candidate?.error?.status ?? candidate?.status;
      if (typeof code === "number") parsedCode = code;
      if (typeof statusText === "string") parsedStatusText = statusText;
    }
  } catch {
    // Ignore non-JSON error strings
  }

  const upper = `${rawMessage} ${parsedStatusText}`.toUpperCase();
  const isCapacity =
    parsedCode === 503 ||
    upper.includes("503") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("HIGH DEMAND") ||
    upper.includes("OVERLOADED");
  const isRateLimit =
    parsedCode === 429 ||
    upper.includes("429") ||
    upper.includes("RESOURCE_EXHAUSTED");
  const isAuth =
    parsedCode === 403 ||
    parsedCode === 401 ||
    upper.includes("PERMISSION_DENIED") ||
    upper.includes("API_KEY_INVALID") ||
    rawMessage.includes("GEMINI_API_KEY");

  return {
    status: parsedCode,
    isCapacity,
    isRateLimit,
    isAuth,
    rawMessage,
  };
}

function buildFriendlyApiError(err: unknown): ResilientApiError {
  if (err instanceof ResilientApiError) {
    return err;
  }
  const info = classifyGeminiError(err);

  if (info.isAuth) {
    return new ResilientApiError(
      403,
      "AUTH",
      "Gemini API access could not be verified. Please check GEMINI_API_KEY in Settings > Secrets."
    );
  }
  if (info.isCapacity) {
    return new ResilientApiError(
      503,
      "CAPACITY",
      "Doomskimmer's analysis engine is currently experiencing a temporary spike in demand. Our systems have tried multiple times, but the model is busy. Please wait a moment and try again."
    );
  }
  if (info.isRateLimit) {
    return new ResilientApiError(
      429,
      "RATE_LIMIT",
      "Doomskimmer is temporarily rate-limited due to high request volume. Please wait a moment and try again."
    );
  }

  // Strip any raw JSON payload so the client never sees raw JSON strings
  const looksLikeJson = info.rawMessage.trim().startsWith("{");
  const cleanMessage = looksLikeJson
    ? "Doomskimmer encountered a temporary processing error. Please try again."
    : info.rawMessage || "An unexpected error occurred during processing.";

  return new ResilientApiError(500, "SERVER_ERROR", cleanMessage);
}

async function generateContentWithResilience(
  ai: GoogleGenAI,
  requestParams: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">,
  fallbackChain: readonly string[] = MODEL_FALLBACK_CHAIN
) {
  let lastError: unknown = null;

  for (let modelIdx = 0; modelIdx < fallbackChain.length; modelIdx++) {
    const modelName = fallbackChain[modelIdx];

    for (let attempt = 1; attempt <= RETRY_CONFIG.maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          model: modelName,
          ...requestParams,
        });
      } catch (err) {
        lastError = err;
        const info = classifyGeminiError(err);
        const isRetryable = info.isCapacity || info.isRateLimit;

        if (!isRetryable) {
          throw buildFriendlyApiError(err);
        }

        if (attempt < RETRY_CONFIG.maxAttempts) {
          const exponentialDelay =
            RETRY_CONFIG.baseDelayMs * Math.pow(2, attempt - 1);
          const jitter = Math.floor(Math.random() * (RETRY_CONFIG.maxJitterMs + 1));
          const waitMs = exponentialDelay + jitter;
          console.warn(
            `[Gemini Resilience] ${modelName} returned ${
              info.isCapacity ? "503 CAPACITY" : "429 RATE_LIMIT"
            } on attempt ${attempt}/${RETRY_CONFIG.maxAttempts}. Retrying in ${waitMs}ms...`
          );
          await sleep(waitMs);
        } else {
          console.warn(
            `[Gemini Resilience] ${modelName} exhausted ${RETRY_CONFIG.maxAttempts} attempts.${
              modelIdx < fallbackChain.length - 1
                ? ` Falling back to ${fallbackChain[modelIdx + 1]}.`
                : " No fallback models remaining."
            }`
          );
        }
      }
    }
  }

  throw buildFriendlyApiError(lastError);
}

function sendApiError(res: Response, err: unknown): void {
  const friendly = buildFriendlyApiError(err);
  res.status(friendly.status).json({
    success: false,
    errorType: friendly.errorType,
    message: friendly.message,
  });
}

const VALID_RATINGS = [
  "S",
  "A+",
  "A",
  "A-",
  "B+",
  "B",
  "B-",
  "C+",
  "C",
  "C-",
  "D+",
  "D",
  "D-",
  "F",
];

async function buildFilePart(
  ai: GoogleGenAI,
  params: { fileName: string; mimeType: string; base64Data?: string; geminiFileUri?: string }
) {
  if (params.geminiFileUri) {
    if (
      !params.geminiFileUri.startsWith("https://generativelanguage.googleapis.com/")
    ) {
      throw new Error("Invalid Gemini file reference URI.");
    }
    return {
      part: createPartFromUri(params.geminiFileUri, params.mimeType),
      geminiFileUri: params.geminiFileUri,
      sizeBytes: 0,
    };
  }

  if (!params.base64Data) {
    throw new Error("File payload is missing.");
  }

  const buffer = Buffer.from(params.base64Data, "base64");
  if (buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error("File exceeds the 28 MB upload limit.");
  }

  if (buffer.length <= INLINE_FILE_BYTE_LIMIT) {
    return {
      part: {
        inlineData: {
          mimeType: params.mimeType,
          data: params.base64Data,
        },
      },
      geminiFileUri: undefined,
      sizeBytes: buffer.length,
    };
  }

  // Large files (>10 MB) use the Gemini Files API
  const blob = new Blob([buffer], { type: params.mimeType });
  let uploaded = await ai.files.upload({
    file: blob,
    config: {
      mimeType: params.mimeType,
      displayName: params.fileName.slice(0, 120),
    },
  });

  for (let attempt = 0; attempt < 10 && uploaded.state === "PROCESSING"; attempt++) {
    await new Promise((r) => setTimeout(r, 1200));
    if (uploaded.name) {
      uploaded = await ai.files.get({ name: uploaded.name });
    }
  }

  if (uploaded.state === "FAILED" || !uploaded.uri) {
    throw new Error("Gemini Files API failed to process the uploaded file.");
  }

  return {
    part: createPartFromUri(uploaded.uri, uploaded.mimeType || params.mimeType),
    geminiFileUri: uploaded.uri,
    sizeBytes: buffer.length,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "40mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "doomskimmer" });
  });

  app.post("/api/analyze", async (req: Request, res: Response) => {
    let input: { title: string; tabTitle: string; content: string };
    try {
      input = sanitizeDocInput(req.body);
    } catch (err) {
      res.status(400).json({
        success: false,
        errorType: "INVALID_REQUEST",
        message: err instanceof Error ? err.message : "Invalid input.",
      });
      return;
    }

    try {
      const { ai } = clients();

      // Stage 1: Core Concept Analysis (uses exponential backoff + model fallback)
      const conceptRes = await generateContentWithResilience(ai, {
        contents: [
          `Document Title: ${input.title}`,
          `Selected Tab: ${input.tabTitle}`,
          `--- DOCUMENT CONTENT START ---`,
          input.content,
          `--- DOCUMENT CONTENT END ---`,
        ].join("\n\n"),
        config: {
          systemInstruction: [
            "You are Doomskimmer, an analytical document perception unit.",
            "Analyze the concept conveyed by the provided document tab.",
            "Adopt a formal, calm, and slightly robotic persona.",
            "Use clear, simple, direct wording. Do NOT use unnecessarily complex words or ornate phrasing, except for necessary domain jargon that belongs to the document itself.",
            "Identify the main topic, core purpose, key claims, document structure, your analytical perception of what the paper is conveying, and a concise spoken interpretation (100 to 150 words) designed to be read aloud smoothly in a formal, calm, slightly robotic cadence without markdown symbols or bullet punctuation.",
          ].join(" "),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mainTopic: {
                type: Type.STRING,
                description: "The central subject of the document in 1-2 clear sentences.",
              },
              purpose: {
                type: Type.STRING,
                description: "Why the document exists and what it aims to achieve.",
              },
              keyClaims: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 to 5 primary claims or arguments conveyed by the document.",
              },
              structureSummary: {
                type: Type.STRING,
                description: "How the document organizes its ideas from start to finish.",
              },
              aiPerception: {
                type: Type.STRING,
                description:
                  "Doomskimmer's analytical perception of the underlying concept, framing, and intent.",
              },
              conciseInterpretation: {
                type: Type.STRING,
                description:
                  "A detailed yet concise spoken interpretation (100-150 words) written in a formal, calm, slightly robotic tone using plain wording except necessary jargon. No markdown.",
              },
            },
            required: [
              "mainTopic",
              "purpose",
              "keyClaims",
              "structureSummary",
              "aiPerception",
              "conciseInterpretation",
            ],
          },
        },
      });

      const rawConcept = (conceptRes.text ?? "").trim();
      if (!rawConcept) {
        throw new Error("Empty analysis response received from Gemini.");
      }
      const conceptParsed = JSON.parse(rawConcept) as {
        mainTopic: string;
        purpose: string;
        keyClaims: string[];
        structureSummary: string;
        aiPerception: string;
        conciseInterpretation: string;
      };

      // Stage 2: Google Search Grounding Fact-Check Cross-Reference
      const claimsText = (conceptParsed.keyClaims || [])
        .map((c, idx) => `${idx + 1}. ${c}`)
        .join("\n");

      const factCheckPrompt = [
        `Cross-reference the following document claims against current real-world information using Google Search.`,
        `Document Title: ${input.title}`,
        `Main Topic: ${conceptParsed.mainTopic}`,
        `Claims to Verify:\n${claimsText}`,
        `Document Context Excerpt:\n${input.content.slice(0, 8000)}`,
        `Return ONLY a raw JSON object (no markdown fences) with this exact shape:`,
        `{`,
        `  "overallVerdict": "VERIFIED" | "PARTIALLY_VERIFIED" | "DISPUTED" | "UNVERIFIABLE",`,
        `  "summary": "2 to 3 formal, clear sentences summarizing how the claims align with verified real-world information.",`,
        `  "spokenNote": "1 concise sentence summarizing the fact-check verdict for formal robotic voice narration.",`,
        `  "claims": [`,
        `    { "claim": "...", "verdict": "VERIFIED" | "PARTIALLY_VERIFIED" | "DISPUTED" | "UNVERIFIABLE", "explanation": "1-2 sentences referencing real-world evidence." }`,
        `  ]`,
        `}`,
      ].join("\n\n");

      const factRes = await generateContentWithResilience(ai, {
        contents: factCheckPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          systemInstruction:
            "You are Doomskimmer's real-world verification module. Use Google Search to check factual claims against current real-world evidence. Keep wording formal, calm, and plain except necessary jargon. Output valid JSON only.",
        },
      });

      const groundingMeta = factRes.candidates?.[0]?.groundingMetadata;
      const rawChunks = Array.isArray(groundingMeta?.groundingChunks)
        ? groundingMeta.groundingChunks
        : [];
      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of rawChunks) {
        const uri = safeWebUrl(chunk?.web?.uri);
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({
            title:
              typeof chunk?.web?.title === "string" && chunk.web.title.trim()
                ? chunk.web.title.trim()
                : new URL(uri).hostname,
            uri,
          });
        }
      }
      const searchQueries = Array.isArray(groundingMeta?.webSearchQueries)
        ? groundingMeta.webSearchQueries.filter(
            (q): q is string => typeof q === "string" && q.trim().length > 0
          )
        : [];

      const rawFactText = stripJsonFences(factRes.text ?? "");
      let factParsed: {
        overallVerdict?: unknown;
        summary?: unknown;
        spokenNote?: unknown;
        claims?: Array<{ claim?: unknown; verdict?: unknown; explanation?: unknown }>;
      } = {};

      try {
        factParsed = JSON.parse(rawFactText);
      } catch {
        factParsed = {
          overallVerdict: sources.length > 0 ? "PARTIALLY_VERIFIED" : "UNVERIFIABLE",
          summary:
            rawFactText ||
            "Real-world cross-referencing completed using Google Search grounding.",
          claims: (conceptParsed.keyClaims || []).map((c) => ({
            claim: c,
            verdict: "UNVERIFIABLE",
            explanation:
              "Cross-referenced against search results; review grounded sources below.",
          })),
        };
      }

      const overallVerdict = normalizeVerdict(factParsed.overallVerdict);
      const factSummary =
        typeof factParsed.summary === "string" && factParsed.summary.trim()
          ? factParsed.summary.trim()
          : "Claims cross-referenced against current Google Search sources.";

      const checkedClaims = Array.isArray(factParsed.claims)
        ? factParsed.claims.map((c, idx) => ({
            claim:
              typeof c?.claim === "string" && c.claim.trim()
                ? c.claim.trim()
                : conceptParsed.keyClaims[idx] || `Claim ${idx + 1}`,
            verdict: normalizeVerdict(c?.verdict),
            explanation:
              typeof c?.explanation === "string" && c.explanation.trim()
                ? c.explanation.trim()
                : "Evaluated against current search sources.",
          }))
        : (conceptParsed.keyClaims || []).map((c) => ({
            claim: c,
            verdict: overallVerdict,
            explanation: factSummary,
          }));

      const spokenFactAddon =
        typeof factParsed.spokenNote === "string" && factParsed.spokenNote.trim()
          ? factParsed.spokenNote.trim()
          : `Fact-check status is ${overallVerdict.toLowerCase().replace(/_/g, " ")}. ${factSummary}`;

      res.json({
        ...conceptParsed,
        conciseInterpretation: `${conceptParsed.conciseInterpretation} ${spokenFactAddon}`,
        factCheck: {
          overallVerdict,
          summary: factSummary,
          claims: checkedClaims,
          sources,
          searchQueries,
          checkedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.post("/api/consistency", async (req: Request, res: Response) => {
    let input: { title: string; tabTitle: string; content: string };
    try {
      input = sanitizeDocInput(req.body);
    } catch (err) {
      res.status(400).json({
        success: false,
        errorType: "INVALID_REQUEST",
        message: err instanceof Error ? err.message : "Invalid input.",
      });
      return;
    }

    try {
      const { ai } = clients();
      const response = await generateContentWithResilience(ai, {
        contents: [
          `Document Title: ${input.title}`,
          `Selected Tab: ${input.tabTitle}`,
          `--- DOCUMENT CONTENT START ---`,
          input.content,
          `--- DOCUMENT CONTENT END ---`,
        ].join("\n\n"),
        config: {
          systemInstruction: [
            "You are Doomskimmer, an analytical document consistency and coherence auditor.",
            "Evaluate the logical coherence, internal consistency, terminology alignment, structural flow, and claim-to-evidence alignment of the document.",
            "Assign a single rating strictly from this scale (highest to lowest): S, A+, A, A-, B+, B, B-, C+, C, C-, D+, D, D-, F.",
            "Speak and write in a formal, calm, slightly robotic tone. Use clear, straightforward words and avoid complex wording except for necessary jargon.",
            "Always provide AT LEAST 3 concrete suggestions for adjustments (even for high-scoring documents, suggest refinements to maximize coherence). For every suggestion, state clearly what to adjust and explain exactly how overall document consistency and the projected rating would be affected if changed based on that suggestion.",
            "Also generate a spokenSummary (120 to 180 words) with no markdown symbols, stating the rating, key feedback, and core improvement trajectory for formal calm robotic voice playback.",
          ].join(" "),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rating: {
                type: Type.STRING,
                enum: VALID_RATINGS,
                description: "Coherence and consistency grade from S (highest) down to F (lowest).",
              },
              ratingRationale: {
                type: Type.STRING,
                description: "One-paragraph concise justification for the assigned rating.",
              },
              feedback: {
                type: Type.STRING,
                description:
                  "Detailed coherence assessment covering logical flow, terminology consistency, and structural alignment.",
              },
              spokenSummary: {
                type: Type.STRING,
                description:
                  "Plain-text transcript (120-180 words) for formal, calm, slightly robotic voice output, stating the rating, feedback, and adjustment impact.",
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    issueArea: {
                      type: Type.STRING,
                      description: "Section, claim, or pattern where inconsistency or drift appears.",
                    },
                    currentObservation: {
                      type: Type.STRING,
                      description: "What is currently observed in the text.",
                    },
                    adjustment: {
                      type: Type.STRING,
                      description: "Concrete adjustment to apply to the document.",
                    },
                    consistencyImpact: {
                      type: Type.STRING,
                      description:
                        "How the document's consistency and coherence would change if this suggestion is applied.",
                    },
                    projectedRatingShift: {
                      type: Type.STRING,
                      description: "Expected grade or score movement, e.g. 'B -> A-' or 'A -> A+'.",
                    },
                  },
                  required: [
                    "id",
                    "issueArea",
                    "currentObservation",
                    "adjustment",
                    "consistencyImpact",
                    "projectedRatingShift",
                  ],
                },
                description: "At least 3 concrete consistency adjustments and their impact.",
              },
            },
            required: ["rating", "ratingRationale", "feedback", "spokenSummary", "suggestions"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        throw new Error("Empty consistency check response received from Gemini.");
      }
      const parsed = JSON.parse(rawText);
      if (!VALID_RATINGS.includes(parsed.rating)) {
        parsed.rating = "B";
      }
      if (!Array.isArray(parsed.suggestions) || parsed.suggestions.length < 3) {
        throw new Error("Incomplete consistency suggestions received from model. Please retry.");
      }
      res.json(parsed);
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.post("/api/files/analyze", async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const fileName =
      typeof body?.fileName === "string" && body.fileName.trim()
        ? body.fileName.trim().slice(0, 200)
        : "";
    const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim() : "";
    const base64Data = typeof body?.base64Data === "string" ? body.base64Data.trim() : "";

    if (!fileName || !ALLOWED_FILE_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        success: false,
        errorType: "INVALID_REQUEST",
        message:
          "Unsupported file type. Upload a PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) file.",
      });
      return;
    }

    try {
      const { ai } = clients();
      const { part, geminiFileUri, sizeBytes } = await buildFilePart(ai, {
        fileName,
        mimeType,
        base64Data,
      });

      const response = await generateContentWithResilience(ai, {
        contents: [
          part,
          {
            text: `Analyze the uploaded file "${fileName}". Provide a clear executive summary, 4 to 7 key points, structured data pairs (key metrics, entities, dates, tables, or section highlights), and a faithful plain-text extraction of the document's readable content so users can skim and run further checks.`,
          },
        ],
        config: {
          systemInstruction:
            "You are Doomskimmer's document and file extraction unit. Read the attached PDF, Word, Excel, or PowerPoint file accurately. Summarize key points, extract structured data pairs, and transcribe readable content without fabricating facts.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: "Clear executive summary of the uploaded file.",
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "4 to 7 key points grounded in the file.",
              },
              structuredData: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                  },
                  required: ["label", "value"],
                },
                description: "Extracted structured key-value data items from the file.",
              },
              extractedText: {
                type: Type.STRING,
                description: "Faithful plain-text extraction of the file's sections and content.",
              },
            },
            required: ["summary", "keyPoints", "structuredData", "extractedText"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        throw new Error("Empty response returned while analyzing uploaded file.");
      }
      const parsed = JSON.parse(rawText);
      res.json({
        fileName,
        mimeType,
        sizeBytes,
        geminiFileUri,
        ...parsed,
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.post("/api/files/ask", async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const fileName =
      typeof body?.fileName === "string" ? body.fileName.trim().slice(0, 200) : "Document";
    const mimeType = typeof body?.mimeType === "string" ? body.mimeType.trim() : "";
    const base64Data = typeof body?.base64Data === "string" ? body.base64Data.trim() : undefined;
    const geminiFileUri =
      typeof body?.geminiFileUri === "string" ? body.geminiFileUri.trim() : undefined;
    const question =
      typeof body?.question === "string" ? body.question.trim().slice(0, 2000) : "";

    if (!question) {
      res.status(400).json({
        success: false,
        errorType: "INVALID_REQUEST",
        message: "Please enter a question grounded in the uploaded file.",
      });
      return;
    }
    if (!ALLOWED_FILE_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        success: false,
        errorType: "INVALID_REQUEST",
        message: "Invalid file MIME type.",
      });
      return;
    }

    try {
      const { ai } = clients();
      const { part } = await buildFilePart(ai, {
        fileName,
        mimeType,
        base64Data,
        geminiFileUri,
      });

      const response = await generateContentWithResilience(ai, {
        contents: [
          part,
          {
            text: `Answer the following question strictly grounded in the uploaded file "${fileName}". If the file does not contain the answer, state that clearly.\n\nQuestion: ${question}`,
          },
        ],
        config: {
          systemInstruction:
            "You are Doomskimmer. Answer user questions strictly based on the attached file in clear, formal, concise language.",
        },
      });

      const answer = (response.text ?? "").trim();
      if (!answer) {
        throw new Error("No answer returned from Gemini.");
      }
      res.json({ answer });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.post("/api/tts", async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 2600) : "";
    if (!text) {
      res.status(400).json({
        success: false,
        errorType: "INVALID_REQUEST",
        message: "Text is required for speech synthesis.",
      });
      return;
    }

    try {
      const { ttsAi } = clients();
      const response = await generateContentWithResilience(
        ttsAi,
        {
          contents: [
            {
              role: "user",
              parts: [
                {
                  text,
                  speechMetadata: {
                    style:
                      "Formal, calm, measured, low-pitch, slightly robotic analytical AI narrator with steady pacing",
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Charon" },
              },
            },
          },
        },
        ["gemini-3.8-flash-lite-tts"]
      );

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const base64Audio = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType || "audio/wav";
      if (!base64Audio) {
        throw new Error("Speech synthesis returned no audio payload.");
      }
      res.json({ audioBase64: base64Audio, mimeType });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Doomskimmer server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Doomskimmer server:", err);
  process.exit(1);
});
