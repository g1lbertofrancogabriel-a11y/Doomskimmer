import type { AnalyzeResult, ConsistencyResult } from "../types/doomskimmer";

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

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Concept analysis failed (${response.status}).`);
  }
  return data as AnalyzeResult;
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

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Consistency check failed (${response.status}).`);
  }
  return data as ConsistencyResult;
}
