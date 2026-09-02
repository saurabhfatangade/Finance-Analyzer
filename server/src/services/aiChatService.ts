import { prisma } from "../config/prisma.js";
import { anthropic, CLAUDE_MODEL } from "../ai/claudeService.js";
import { AI_TOOLS, executeTool } from "../ai/tools.js";
import { AI_CONTROLLER_SYSTEM_PROMPT } from "../ai/systemPrompt.js";
import { AppError } from "../middleware/errorHandler.js";
import { logger } from "../utils/logger.js";
import type { AuthenticatedUser } from "../types/express.js";
import type Anthropic from "@anthropic-ai/sdk";

const MAX_TOOL_ROUNDS = 6;

export async function sendChatMessage(
  actor: AuthenticatedUser,
  message: string,
  conversationId?: string
) {
  if (!anthropic) {
    throw new AppError(
      "The AI Controller is not configured. Set ANTHROPIC_API_KEY on the server to enable it.",
      503
    );
  }

  const conversation = conversationId
    ? await prisma.aIConversation.findUnique({ where: { id: conversationId } })
    : await prisma.aIConversation.create({
        data: { userId: actor.id, title: message.slice(0, 80) },
      });

  if (!conversation) throw new AppError("Conversation not found", 404);
  if (conversation.userId !== actor.id) throw new AppError("Not your conversation", 403);

  await prisma.aIMessage.create({
    data: { conversationId: conversation.id, role: "user", content: message },
  });

  // Rebuild history for Claude from persisted messages (simple text-only
  // history; tool calls within a single turn are handled in-memory below
  // and only the final assistant text is persisted per turn).
  const history = await prisma.aIMessage.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "asc" },
  });

  const messages: Anthropic.MessageParam[] = history.map((m: { role: string; content: string }) => ({
    role: m.role === "user" ? "user" : "assistant",
    content: m.content,
  }));

  const toolCallLog: { toolName: string; input: unknown; output: unknown }[] = [];
  let finalText = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 1500,
      system: AI_CONTROLLER_SYSTEM_PROMPT,
      tools: AI_TOOLS,
      messages,
    });

    const textBlocks = response.content.filter((b): b is Anthropic.TextBlock => b.type === "text");
    finalText = textBlocks.map((b) => b.text).join("\n");

    const toolUseBlocks = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
    );

    if (toolUseBlocks.length === 0 || response.stop_reason !== "tool_use") {
      break;
    }

    messages.push({ role: "assistant", content: response.content });

    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const block of toolUseBlocks) {
      const output = await executeTool(block.name, block.input, { actor });
      toolCallLog.push({ toolName: block.name, input: block.input, output });
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(output),
      });
    }

    messages.push({ role: "user", content: toolResults });
  }

  const assistantMessage = await prisma.aIMessage.create({
    data: { conversationId: conversation.id, role: "assistant", content: finalText || "(no response)" },
  });

  if (toolCallLog.length > 0) {
    await prisma.aIToolCall.createMany({
      data: toolCallLog.map((t) => ({
        messageId: assistantMessage.id,
        toolName: t.toolName,
        input: t.input as any,
        output: t.output as any,
      })),
    });
  }

  logger.info("AI chat turn complete", { conversationId: conversation.id, toolCalls: toolCallLog.length });

  return {
    conversationId: conversation.id,
    message: finalText || "(no response)",
    toolCalls: toolCallLog,
  };
}

export async function listConversations(actor: AuthenticatedUser) {
  return prisma.aIConversation.findMany({
    where: { userId: actor.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function getConversation(actor: AuthenticatedUser, id: string) {
  const conversation = await prisma.aIConversation.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" }, include: { toolCalls: true } } },
  });
  if (!conversation) throw new AppError("Conversation not found", 404);
  if (conversation.userId !== actor.id) throw new AppError("Not your conversation", 403);
  return conversation;
}
