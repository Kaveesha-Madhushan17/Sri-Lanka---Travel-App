"use client";
// /chat — Polished AI Travel Concierge workspace with fixed-height scrollable thread,
// New/Clear Chat button, Stop streaming (AbortController), Copy answer, and live pgvector/Pinecone switcher.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Landmark,
  Mountain,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Sun,
  TrainFront,
  User,
} from "lucide-react";

import { MarkdownContent } from "@/components/markdown-content";
import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getChatStatus,
  streamChatAnswer,
  type ChatMeta,
  type ChatSource,
  type ChatStatusOut,
} from "@/lib/api/client";

const STARTER_PROMPTS = [
  {
    icon: Mountain,
    label: "Family & Climbing",
    question: "Can I visit Sigiriya with kids?",
  },
  {
    icon: Sun,
    label: "Monsoon & Seasons",
    question: "Which beaches are best in August?",
  },
  {
    icon: Landmark,
    label: "Culture & Etiquette",
    question: "What is the temple dress code and Poya day rule?",
  },
  {
    icon: TrainFront,
    label: "Trains & Routes",
    question: "How do I travel from Kandy to Ella and how much does it cost?",
  },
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
  const { info: toastInfo, success: toastSuccess, error: toastError } = useToast();
  const [status, setStatus] = useState<ChatStatusOut | null>(null);
  const [selectedStore, setSelectedStore] = useState<"pgvector" | "pinecone">("pgvector");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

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
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  function handleStop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
  }

  function handleClearChat() {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setMessages([]);
    setInput("");
    toastInfo("Chat cleared", "Started a fresh conversation.");
  }

  async function handleCopy(msg: Message) {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      toastSuccess("Copied", "Answer copied to clipboard.");
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      toastError("Copy failed", "Your browser blocked clipboard access.");
    }
  }

  async function askQuestion(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || sending) return;

    const controller = new AbortController();
    abortRef.current = controller;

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
        signal: controller.signal,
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
    } catch (err) {
      // Ignore intentional user aborts
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        toastError("Connection interrupted", "Please try asking again.");
      }
    } finally {
      abortRef.current = null;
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
    <div className="mx-auto flex h-[calc(100dvh-8.5rem)] min-h-[540px] max-w-4xl flex-col px-4 py-5">
      {/* Main Chat Shell */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
        {/* Compact Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-background/70 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold leading-tight text-foreground">
                Tour Sri AI Concierge
              </h1>
              <p className="text-xs text-muted-foreground">
                Verified Sri Lanka guides + live web fallback
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Vector Store Toggle */}
            {status && (
              <div
                className="inline-flex items-center rounded-lg border bg-muted/60 p-0.5 text-xs"
                role="group"
                aria-label="Select vector database"
              >
                <button
                  type="button"
                  onClick={() => setSelectedStore("pgvector")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    selectedStore === "pgvector"
                      ? "bg-card text-primary shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Database className="h-3 w-3" />
                  pgvector
                </button>
                <button
                  type="button"
                  disabled={!status.pinecone_configured}
                  onClick={() => setSelectedStore("pinecone")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors disabled:opacity-40 ${
                    selectedStore === "pinecone"
                      ? "bg-card text-primary shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Database className="h-3 w-3" />
                  Pinecone
                </button>
              </div>
            )}

            {/* Clear / New Chat button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={messages.length === 0 && !sending}
              onClick={handleClearChat}
              title="Clear conversation"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New chat
            </Button>
          </div>
        </div>

        {/* Scrollable Message Thread */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 py-4 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary shadow-xs">
                <Bot className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight">
                  Where in Sri Lanka can I help you explore?
                </h2>
                <p className="text-sm text-muted-foreground">
                  Ask about entry fees, train routes, seasons, food, or temple etiquette. Every
                  answer cites its source.
                </p>
              </div>

              <div className="grid w-full gap-2.5 text-left sm:grid-cols-2">
                {STARTER_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.question}
                      type="button"
                      onClick={() => askQuestion(item.question)}
                      className="group flex items-start gap-3 rounded-xl border bg-background p-3.5 transition-all hover:border-primary/50 hover:bg-accent/40 hover:shadow-xs"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary group-hover:bg-primary group-hover:text-primary-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-primary">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-xs font-medium text-foreground">
                          {item.question}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] space-y-3 rounded-2xl px-4 py-3 text-sm ${
                      msg.role === "user"
                        ? "rounded-tr-sm bg-primary text-primary-foreground shadow-xs"
                        : "rounded-tl-sm border bg-background/80 text-foreground"
                    }`}
                  >
                    {/* Assistant metadata bar: mode badge + copy button */}
                    {msg.role === "assistant" && (msg.mode || msg.content) && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msg.mode === "verified_db" && (
                            <Badge variant="default" className="gap-1 text-[11px]">
                              <CheckCircle2 className="h-3 w-3" />
                              Verified Tour Sri · {msg.vectorStore}
                            </Badge>
                          )}
                          {msg.mode === "web_search" && (
                            <Badge variant="secondary" className="gap-1 text-[11px]">
                              <Globe className="h-3 w-3 text-primary" />
                              Web Search Fallback
                            </Badge>
                          )}
                          {msg.mode === "no_data" && (
                            <Badge variant="outline" className="text-[11px]">
                              Not in database
                            </Badge>
                          )}
                        </div>

                        {msg.content && !msg.streaming && (
                          <button
                            type="button"
                            onClick={() => handleCopy(msg)}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            title="Copy answer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-primary" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Message content */}
                    {msg.role === "user" ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : msg.content ? (
                      <MarkdownContent content={msg.content} />
                    ) : (
                      <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
                        <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-primary" />
                        <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                        <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                        <span>Searching {selectedStore}…</span>
                      </div>
                    )}

                    {/* Clickable Source Pills */}
                    {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                      <div className="border-t pt-2.5">
                        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                                className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:border-primary hover:bg-accent"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {src.title}
                              </a>
                            ) : (
                              <Link
                                key={src.url}
                                href={src.url}
                                className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:border-primary hover:bg-accent"
                              >
                                <span>{src.title}</span>
                                {src.score !== null && (
                                  <span className="text-[10px] text-muted-foreground">
                                    {Math.round(src.score * 100)}%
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
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Sticky Composer */}
        <form onSubmit={handleSubmit} className="border-t bg-background/80 p-3 sm:p-4">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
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
              className="min-h-11 flex-1 rounded-xl border border-input bg-card px-4 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {sending ? (
              <Button type="button" variant="outline" size="lg" onClick={handleStop}>
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </Button>
            ) : (
              <Button type="submit" size="lg" disabled={!input.trim()}>
                <Send className="h-4 w-4" />
                Ask
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
