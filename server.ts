import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_DOC_CHARS = 120_000;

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
    throw new Error("The selected document tab contains no readable text content.");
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

function extractErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
  if (msg.includes("GEMINI_API_KEY")) {
    return { status: 500, message: msg };
  }
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message:
        "Gemini API access denied or invalid API key. Please check GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Gemini API rate limit reached. Please retry in a few moments.",
    };
  }
  return { status: 500, message: msg };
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "doomskimmer" });
  });

  app.post("/api/analyze", async (req: Request, res: Response) => {
    let input: { title: string; tabTitle: string; content: string };
    try {
      input = sanitizeDocInput(req.body);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Invalid input." });
      return;
    }

    try {
      const { ai } = clients();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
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
            "Identify the main topic, core purpose, key claims, document structure, your analytical perception of what the paper is conveying, and a concise spoken interpretation (110 to 160 words) designed to be read aloud smoothly in a formal, calm, slightly robotic cadence without markdown symbols or bullet punctuation.",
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
                  "A detailed yet concise spoken interpretation (110-160 words) written in a formal, calm, slightly robotic tone using plain wording except necessary jargon. No markdown.",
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

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        throw new Error("Empty analysis response received from Gemini.");
      }
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/consistency", async (req: Request, res: Response) => {
    let input: { title: string; tabTitle: string; content: string };
    try {
      input = sanitizeDocInput(req.body);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Invalid input." });
      return;
    }

    try {
      const { ai } = clients();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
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
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/tts", async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 2600) : "";
    if (!text) {
      res.status(400).json({ error: "Text is required for speech synthesis." });
      return;
    }

    try {
      const { ttsAi } = clients();
      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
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
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const base64Audio = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType || "audio/wav";
      if (!base64Audio) {
        throw new Error("Speech synthesis returned no audio payload.");
      }
      res.json({ audioBase64: base64Audio, mimeType });
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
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
