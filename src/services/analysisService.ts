import type {
  AnalyzeResult,
  ConsistencyResult,
  UploadedFileStructuredItem,
} from "../types/doomskimmer";

const CAPACITY_FRIENDLY_MESSAGE =
  "Doomskimmer's analysis engine is currently experiencing a temporary spike in demand. Our systems have tried multiple times, but the model is busy. Please wait a moment and try again.";

export class AnalysisApiError extends Error {
  errorType: string;

  constructor(message: string, errorType = "SERVER_ERROR") {
    super(message);
    this.errorType = errorType;
  }
}

export function sanitizeFriendlyErrorMessage(
  rawMessage: unknown,
  fallbackMessage = CAPACITY_FRIENDLY_MESSAGE
): string {
  if (typeof rawMessage !== "string" || !rawMessage.trim()) {
    return fallbackMessage;
  }
  const trimmed = rawMessage.trim();
  const upper = trimmed.toUpperCase();
  if (
    trimmed.startsWith("{") ||
    upper.includes('"ERROR"') ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("HIGH DEMAND") ||
    upper.includes("503")
  ) {
    return CAPACITY_FRIENDLY_MESSAGE;
  }
  if (upper.includes("429") || upper.includes("RESOURCE_EXHAUSTED")) {
    return "Doomskimmer is temporarily rate-limited due to high request volume. Please wait a moment and try again.";
  }
  return trimmed;
}

async function parseErrorResponse(
  response: Response,
  defaultMessage: string
): Promise<AnalysisApiError> {
  const data = (await response.json().catch(() => ({}))) as {
    message?: unknown;
    error?: unknown;
    errorType?: unknown;
  };

  const errorType =
    typeof data.errorType === "string"
      ? data.errorType
      : response.status === 503
      ? "CAPACITY"
      : response.status === 429
      ? "RATE_LIMIT"
      : "SERVER_ERROR";

  const rawMsg =
    typeof data.message === "string"
      ? data.message
      : typeof data.error === "string"
      ? data.error
      : defaultMessage;

  const friendlyMsg =
    errorType === "CAPACITY"
      ? CAPACITY_FRIENDLY_MESSAGE
      : sanitizeFriendlyErrorMessage(rawMsg, defaultMessage);

  return new AnalysisApiError(friendlyMsg, errorType);
}

export async function runConceptAnalysis(params: {
  title: string;
  tabTitle: string;
  content: string;
}): Promise<AnalyzeResult> {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw await parseErrorResponse(
      response,
      "Unable to complete concept analysis right now. Please try again."
    );
  }
  return (await response.json()) as AnalyzeResult;
}

export async function runConsistencyCheck(params: {
  title: string;
  tabTitle: string;
  content: string;
}): Promise<ConsistencyResult> {
  const response = await fetch("/api/consistency", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw await parseErrorResponse(
      response,
      "Unable to complete consistency check right now. Please try again."
    );
  }
  return (await response.json()) as ConsistencyResult;
}

export async function analyzeUploadedFile(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
}): Promise<{
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  geminiFileUri?: string;
  summary: string;
  keyPoints: string[];
  structuredData: UploadedFileStructuredItem[];
  extractedText: string;
}> {
  const response = await fetch("/api/files/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw await parseErrorResponse(
      response,
      "Unable to analyze the uploaded file right now. Please try again."
    );
  }
  return await response.json();
}

export async function askUploadedFile(params: {
  fileName: string;
  mimeType: string;
  base64Data?: string;
  geminiFileUri?: string;
  question: string;
}): Promise<string> {
  const response = await fetch("/api/files/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw await parseErrorResponse(
      response,
      "Unable to answer your question right now. Please try again."
    );
  }
  const data = (await response.json()) as { answer: string };
  return data.answer;
}
