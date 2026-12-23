"use client";
// /chat — AI Travel Concierge powered by Hybrid RAG (pgvector / Pinecone + Gemini SSE streaming
// + Google Search Grounding fallback when a topic isn't in Tour Sri's verified database).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Database,
  ExternalLink,
  Globe,
  Send,
  Sparkles,
  User,
} from "lucide-react";

import { MarkdownContent } from "@/components/markdown-content";
import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  getChatStatus,
  streamChatAnswer,
  type ChatMeta,
  type ChatSource,
  type ChatStatusOut,
} from "@/lib/api/client";

const EXAMPLE_QUESTIONS = [
  "Can I visit Sigiriya with kids?",
  "Which beaches are best in August?",
  "What is the temple dress code and Poya day rule?",
  "How do I travel from Kandy to Ella and how much does it cost?",
  "What Sri Lankan dishes should a first-time visitor try?",
];

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  mode?: ChatMeta["mode"];
  vectorStore?: string;
  sources?: ChatSource[];
  streaming?: boolean;
};

let nextMsgId = 1;

export default function ChatPage() {
  const { error: toastError } = useToast();
  const [status, setStatus] = useState<ChatStatusOut | null>(null);
  const [selectedStore, setSelectedStore] = useState<"pgvector" | "pinecone">("pgvector");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getChatStatus()
      .then((s) => {
        setStatus(s);
        if (s.vector_store === "pinecone" && s.pinecone_configured) {
          setSelectedStore("pinecone");
        } else {
          setSelectedStore("pgvector");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function askQuestion(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || sending) return;

    const userMsg: Message = { id: nextMsgId++, role: "user", content: question };
    const assistantId = nextMsgId++;
    const assistantPlaceholder: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setInput("");
    setSending(true);

    try {
      await streamChatAnswer(question, {
        vectorStore: selectedStore,
        onMeta: (meta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    mode: meta.mode,
                    vectorStore: meta.vector_store,
                    sources: meta.sources,
                  }
                : m,
            ),
          );
        },
        onToken: (text) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + text } : m)),
          );
        },
        onError: (detail) => {
          toastError("AI Concierge error", detail);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: `Sorry, something went wrong: ${detail}`, streaming: false }
                : m,
            ),
          );
        },
        onDone: () => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m)),
          );
        },
      });
    } finally {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m)),
      );
      setSending(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    askQuestion(input);
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
      {/* Header & Vector Store Switcher */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
              <Sparkles className="h-4 w-4" />
              Hybrid RAG Concierge
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-primary">Ask Tour Sri AI</h1>
          </div>

          {status && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={status.ai_configured ? "default" : "outline"}>
                Gemini: {status.ai_configured ? status.llm_model : "Add GEMINI_API_KEY"}
              </Badge>
              {status.web_fallback_enabled && (
                <Badge variant="secondary" className="gap-1">
                  <Globe className="h-3 w-3" />
                  Web Fallback ON
                </Badge>
              )}
            </div>
          )}
        </div>

        <p className="text-sm text-muted-foreground">
          Answers from Tour Sri&apos;s verified places, transport routes, food and etiquette guides
          with source links — and falls back to Google Search when a Sri Lanka travel question
          isn&apos;t in our database yet.
        </p>

        {/* Live Vector Store selector so the student can compare pgvector vs Pinecone */}
        {status && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
              <Database className="h-3.5 w-3.5 text-primary" />
              Vector Store:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={selectedStore === "pgvector" ? "default" : "outline"}
                onClick={() => setSelectedStore("pgvector")}
              >
                pgvector ({status.pgvector_chunks} chunks)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={selectedStore === "pinecone" ? "default" : "outline"}
                disabled={!status.pinecone_configured}
                onClick={() => setSelectedStore("pinecone")}
                title={
                  status.pinecone_configured
                    ? "Query your Pinecone Cloud Vector DB"
                    : "Add PINECONE_API_KEY in .env to enable Pinecone"
                }
              >
                Pinecone {status.pinecone_configured ? "(Connected)" : "(Not set)"}
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Chat Conversation Area */}
      <Card className="flex min-h-[420px] flex-col">
        <CardContent className="flex flex-1 flex-col gap-5 p-5">
          {messages.length === 0 ? (
            <div className="my-auto space-y-5 py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
                <Bot className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Ask anything about travelling in Sri Lanka</h2>
                <p className="text-sm text-muted-foreground">
                  Try one of these example questions to test verified RAG retrieval &amp; streaming:
                </p>
              </div>
              <div className="mx-auto flex max-w-2xl flex-wrap justify-center gap-2">
                {EXAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => askQuestion(q)}
                    className="rounded-full border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-accent"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] space-y-3 rounded-2xl px-4 py-3 text-sm ${
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "border bg-background text-foreground"
                    }`}
                  >
                    {/* Grounding mode badge for assistant messages */}
                    {msg.role === "assistant" && msg.mode && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {msg.mode === "verified_db" && (
                          <Badge variant="default" className="gap-1 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified Tour Sri Data ({msg.vectorStore})
                          </Badge>
                        )}
                        {msg.mode === "web_search" && (
                          <Badge variant="secondary" className="gap-1 text-[11px]">
                            <Globe className="h-3 w-3 text-primary" />
                            Web Search Fallback (Google)
                          </Badge>
                        )}
                        {msg.mode === "no_data" && (
                          <Badge variant="outline" className="text-[11px]">
                            Not in database
                          </Badge>
                        )}
                      </div>
                    )}

                    {/* Message body */}
                    {msg.role === "user" ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : msg.content ? (
                      <MarkdownContent content={msg.content} />
                    ) : (
                      <p className="animate-pulse text-xs text-muted-foreground">
                        Searching knowledge base &amp; generating answer…
                      </p>
                    )}

                    {/* Clickable Source Citations */}
                    {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                      <div className="border-t pt-2.5">
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Sources
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources.map((src) =>
                            src.external ? (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {src.title}
                              </a>
                            ) : (
                              <Link
                                key={src.url}
                                href={src.url}
                                className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent"
                              >
                                {src.title}
                                {src.score !== null && (
                                  <span className="text-[10px] text-muted-foreground">
                                    ({Math.round(src.score * 100)}%)
                                  </span>
                                )}
                              </Link>
                            ),
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </CardContent>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="border-t bg-muted/30 p-3">
          <div className="flex gap-2">
            <label htmlFor="chat-question" className="sr-only">
              Ask a Sri Lanka travel question
            </label>
            <input
              id="chat-question"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  askQuestion(input);
                }
              }}
              placeholder="Ask about Sigiriya, train fares, best beaches in August, temples…"
              disabled={sending}
              className="min-h-11 flex-1 rounded-lg border border-input bg-background px-3.5 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" disabled={sending || !input.trim()}>
              <Send className="h-4 w-4" />
              {sending ? "Thinking…" : "Ask"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
