import Anthropic from "@anthropic-ai/sdk";
import { env, isClaudeConfigured } from "../config/env.js";

export const anthropic = isClaudeConfigured ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;

export const CLAUDE_MODEL = env.CLAUDE_MODEL;
