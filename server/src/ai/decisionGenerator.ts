import { z } from "zod";
import { anthropic, CLAUDE_MODEL } from "./claudeService.js";
import { AI_CONTROLLER_SYSTEM_PROMPT } from "./systemPrompt.js";
import { logger } from "../utils/logger.js";
import { paiseToRupees } from "../financial-engine/normalize.js";
import type Anthropic from "@anthropic-ai/sdk";

const aiDecisionRecommendationSchema = z.object({
  title: z.string().min(1),
  problem: z.string().min(1),
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  confidence: z.number().int().min(0).max(100),
  evidence: z.array(z.string()).min(1),
  recommendation: z.string().min(1),
  assumptions: z.array(z.string()).optional(),
  requiresApproval: z.boolean(),
});

export type AIDecisionRecommendation = z.infer<typeof aiDecisionRecommendationSchema>;

/**
 * One-shot (non-conversational) call: given a single anomaly's verified
 * facts, ask Claude to produce a structured decision recommendation
 * matching the schema in product spec §34. This is the piece that closes
 * the architecture loop:
 *
 *   ...DETECT ANOMALY -> ASSESS RISK -> ASK CLAUDE -> CREATE DECISION...
 *
 * Returns null (rather than throwing) if Claude isn't configured or the
 * call fails — the anomaly still exists and is visible in the Risk Center
 * either way; this only decides whether a Decision also gets auto-created
 * from it.
 */
export async function generateDecisionRecommendation(anomaly: {
  type: string;
  severity: string;
  score: number;
  evidence: unknown;
  financialImpact: bigint;
}): Promise<AIDecisionRecommendation | null> {
  if (!anthropic) return null;

  const prompt = `A deterministic anomaly rule has fired. Everything below is a VERIFIED FACT from the backend, not something you should second-guess or recompute:

Type: ${anomaly.type}
Severity: ${anomaly.severity}
Score: ${anomaly.score}/100
Financial impact: ₹${paiseToRupees(anomaly.financialImpact).toLocaleString("en-IN")}
Evidence: ${JSON.stringify(anomaly.evidence)}

Respond with ONLY a JSON object, no markdown fences, no prose before or after, matching exactly this shape:
{
  "title": "short title, e.g. 'Settlement anomaly - merchant concentration'",
  "problem": "1-2 sentences describing what happened, using only the facts above",
  "riskLevel": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "confidence": <integer 0-100>,
  "evidence": ["bullet fact 1", "bullet fact 2"],
  "recommendation": "what a finance team should do next",
  "assumptions": ["any assumption you're making, stated explicitly"],
  "requiresApproval": true | false
}`;

  try {
    const response = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 1024,
      system: AI_CONTROLLER_SYSTEM_PROMPT,
      messages: [{ role: "user", content: prompt }],
    });

    const textBlock = response.content.find(
      (b): b is Anthropic.TextBlock => b.type === "text"
    );
    if (!textBlock) return null;

    const cleaned = textBlock.text.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    return aiDecisionRecommendationSchema.parse(parsed);
  } catch (err) {
    logger.error("Failed to generate AI decision recommendation", {
      anomalyType: anomaly.type,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
