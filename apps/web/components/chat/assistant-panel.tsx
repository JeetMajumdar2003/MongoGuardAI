"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatHistoryMessage } from "@mongoguard/shared";
import { dashboardApi } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Bot, Send, User } from "lucide-react";

interface ChatMessage {
  role: "assistant" | "user";
  text: string;
  evidence?: string[];
  suggestedActions?: string[];
  model?: string;
  grounded?: boolean;
}

interface AssistantPanelProps {
  contextChips: string[];
  draftFromChip?: string;
}

export function AssistantPanel({ contextChips, draftFromChip }: AssistantPanelProps) {
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi! I'm your MongoDB assistant. Ask me about slow queries, security issues, or alert explanations. I only use current metrics and logs — never guessing.",
    },
  ]);

  useEffect(() => {
    if (draftFromChip) setDraft(draftFromChip);
  }, [draftFromChip]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const hintPayload = useMemo(() => contextChips.slice(0, 6), [contextChips]);

  const sendMessage = async () => {
    const question = draft.trim();
    if (!question || loading) return;

    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setDraft("");
    setLoading(true);

    try {
      const historyPayload: ChatHistoryMessage[] = messages
        .map((message) => ({ role: message.role, text: message.text }))
        .slice(-10);

      const response = await dashboardApi.askAssistant(
        question,
        hintPayload,
        historyPayload,
        45
      );

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: response.answer,
          evidence: response.evidence,
          suggestedActions: response.suggestedActions,
          model: response.model,
          grounded: response.grounded
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `Error: ${(error as Error).message}`,
          grounded: false
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-card/30">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border/50 px-4 py-3">
        <Bot className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">AI Assistant</h3>
        <Badge variant="secondary" className="ml-auto text-[10px]">
          Grounded
        </Badge>
      </div>

      {/* Context chips */}
      <div className="flex flex-wrap gap-1.5 border-b border-border/50 px-3 py-2">
        {contextChips.slice(0, 4).map((chip) => (
          <Badge
            key={chip}
            variant="outline"
            className="cursor-pointer truncate text-[10px] hover:bg-muted/50"
            onClick={() => setDraft(chip)}
          >
            {chip.length > 40 ? chip.slice(0, 40) + "…" : chip}
          </Badge>
        ))}
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 px-3 py-2">
        <div className="space-y-3">
          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-2 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
              <div
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  msg.role === "assistant" ? "bg-primary/10" : "bg-muted"
                }`}
              >
                {msg.role === "assistant" ? (
                  <Bot className="h-3 w-3 text-primary" />
                ) : (
                  <User className="h-3 w-3 text-muted-foreground" />
                )}
              </div>

              <div
                className={`max-w-[85%] rounded-lg p-3 text-sm ${
                  msg.role === "assistant"
                    ? "bg-muted/50 text-foreground"
                    : "bg-primary/10 text-foreground"
                }`}
              >
                {msg.role === "assistant" && (msg.model || msg.grounded !== undefined) && (
                  <div className="mb-1 flex items-center gap-1">
                    {msg.model && (
                      <Badge variant="outline" className="text-[9px]">
                        {msg.model}
                      </Badge>
                    )}
                    {msg.grounded !== undefined && (
                      <Badge variant={msg.grounded ? "secondary" : "outline"} className="text-[9px]">
                        {msg.grounded ? "grounded" : "fallback"}
                      </Badge>
                    )}
                  </div>
                )}

                <p className="whitespace-pre-wrap text-xs leading-relaxed">{msg.text}</p>

                {msg.evidence && msg.evidence.length > 0 && (
                  <>
                    <Separator className="my-2" />
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      Evidence
                    </p>
                    <ul className="space-y-0.5">
                      {msg.evidence.map((e, j) => (
                        <li key={j} className="flex items-start gap-1.5 text-[10px] text-muted-foreground">
                          <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-primary" />
                          {e}
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <>
                    <Separator className="my-2" />
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-primary">
                      Suggested Actions
                    </p>
                    <ul className="space-y-0.5">
                      {msg.suggestedActions.map((a, j) => (
                        <li key={j} className="text-[10px] text-primary/80">
                          → {a}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-2">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-3 w-3 text-primary" />
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-muted/50 px-3 py-2">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary/60 [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary/60 [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary/60 [animation-delay:300ms]" />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="flex items-center gap-2 border-t border-border/50 p-3">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about your MongoDB..."
          className="h-9 text-xs"
          onKeyDown={(e) => {
            if (e.key === "Enter") void sendMessage();
          }}
        />
        <Button
          size="sm"
          className="h-9 w-9 p-0"
          onClick={() => void sendMessage()}
          disabled={loading || !draft.trim()}
        >
          <Send className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
