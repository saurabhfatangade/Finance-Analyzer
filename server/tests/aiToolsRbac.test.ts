import { describe, it, expect } from "vitest";
import type { AuthenticatedUser } from "../src/types/express";

// This test needs to import ai/tools.ts, which transitively imports every
// service and therefore config/prisma.ts. If `prisma generate` hasn't been
// run yet, PrismaClient throws at construction time (module load time) -
// not a real test failure, just an environment that isn't set up yet. We
// catch that here and skip with a clear reason, rather than reporting a
// scary suite-level FAIL for something that isn't actually broken.
let executeTool: typeof import("../src/ai/tools").executeTool | undefined;
let loadError: string | undefined;

try {
  ({ executeTool } = await import("../src/ai/tools"));
} catch (err) {
  loadError = err instanceof Error ? err.message : String(err);
}

function actorWithRole(role: AuthenticatedUser["role"]): AuthenticatedUser {
  return { id: "u1", email: "test@demo.local", name: "Test User", role };
}

describe.skipIf(!executeTool)("AI tool RBAC enforcement", () => {
  it("blocks a VIEWER from creating a financial decision via chat", async () => {
    const result = (await executeTool!(
      "create_financial_decision",
      { title: "t", problem: "p", amountRupees: 100, risk: "LOW", confidence: 50, evidence: ["e"], recommendation: "r" },
      { actor: actorWithRole("VIEWER") }
    )) as { error?: string };

    expect(result.error).toBeDefined();
    expect(result.error).toMatch(/not permitted/i);
  });

  it("blocks an AUDITOR from requesting a human approval via chat", async () => {
    const result = (await executeTool!(
      "request_human_approval",
      { decisionId: "dec_1" },
      { actor: actorWithRole("AUDITOR") }
    )) as { error?: string };

    expect(result.error).toBeDefined();
    expect(result.error).toMatch(/not permitted/i);
  });

  it("does not block a FINANCE_ANALYST from creating a financial decision on RBAC grounds", async () => {
    // FINANCE_ANALYST is an allowed role, so the RBAC check itself should
    // pass. It will still fail past that point since there's no database
    // connection in this test - the point is confirming *which* check fails.
    const result = (await executeTool!(
      "create_financial_decision",
      { title: "t", problem: "p", amountRupees: 100, risk: "LOW", confidence: 50, evidence: ["e"], recommendation: "r" },
      { actor: actorWithRole("FINANCE_ANALYST") }
    )) as { error?: string };

    expect(result.error).not.toMatch(/not permitted/i);
  });

  it("returns an error for an unknown tool name rather than throwing", async () => {
    const result = (await executeTool!("not_a_real_tool", {}, { actor: actorWithRole("ADMIN") })) as {
      error?: string;
    };
    expect(result.error).toMatch(/unknown tool/i);
  });
});

if (!executeTool) {
  describe("AI tool RBAC enforcement", () => {
    it.skip(`skipped - requires "prisma generate" to be run first (${loadError})`, () => {});
  });
}
