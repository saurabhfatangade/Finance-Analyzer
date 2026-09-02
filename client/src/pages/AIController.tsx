import { useState, useRef, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { Send, Bot, User, Wrench, Loader2 } from "lucide-react";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import type { AIChatResponse } from "@/types/api";

interface ChatEntry {
  role: "user" | "assistant";
  content: string;
  toolCalls?: { toolName: string; input: unknown; output: unknown }[];
}

const EXAMPLE_QUESTIONS = [
  "Can we afford ₹5 crore of additional payouts today?",
  "Why did liquidity risk increase?",
  "Which settlements require investigation?",
  "What are today's top financial risks?",
  "Which invoices may be duplicates?",
];

export default function AIController() {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const mutation = useMutation({
    mutationFn: async (message: string) => {
      const res = await apiClient.post<AIChatResponse>("/ai/chat", { message, conversationId });
      return res.data;
    },
    onSuccess: (data) => {
      setConversationId(data.conversationId);
      setMessages((prev) => [...prev, { role: "assistant", content: data.message, toolCalls: data.toolCalls }]);
      setError(null);
    },
    onError: (err: any) => {
      setError(
        err?.response?.data?.error?.message ??
          "The AI Controller isn't reachable. If ANTHROPIC_API_KEY isn't set on the server, this feature is disabled."
      );
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, mutation.isPending]);

  function handleSend(text?: string) {
    const message = (text ?? input).trim();
    if (!message || mutation.isPending) return;
    setMessages((prev) => [...prev, { role: "user", content: message }]);
    setInput("");
    mutation.mutate(message);
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <PageHeader title="AI Controller" description="Ask questions grounded in live backend data — never invented figures." />

      <div className="flex-1 bg-card border border-border rounded-lg flex flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div>
              <p className="text-sm text-muted-foreground mb-3">Try asking:</p>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSend(q)}
                    className="text-xs border border-border rounded-full px-3 py-1.5 hover:bg-muted text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : ""}`}>
              {m.role === "assistant" && (
                <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center shrink-0">
                  <Bot size={14} className="text-primary-foreground" />
                </div>
              )}
              <div
                className={`max-w-[75%] rounded-lg px-3.5 py-2.5 text-sm ${
                  m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
                    {m.toolCalls.map((t, ti) => (
                      <div key={ti} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Wrench size={11} />
                        <span className="font-mono">{t.toolName}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {m.role === "user" && (
                <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                  <User size={14} className="text-muted-foreground" />
                </div>
              )}
            </div>
          ))}

          {mutation.isPending && (
            <div className="flex gap-2.5">
              <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center shrink-0">
                <Bot size={14} className="text-primary-foreground" />
              </div>
              <div className="bg-muted rounded-lg px-3.5 py-2.5 text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="animate-spin" size={13} />
                Checking backend data...
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-border p-3 flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="Ask about liquidity, settlements, risk, duplicates..."
            className="flex-1 text-sm rounded-md border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || mutation.isPending}
            className="bg-primary text-primary-foreground rounded-md px-3 py-2 disabled:opacity-50"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
