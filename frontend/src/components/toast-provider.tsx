"use client";
// Custom Tour Sri Toast Notification system styled to match the app's nature-inspired theme.

import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info";

type ToastItem = {
  id: number;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
};

type ToastInput = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
};

type ToastContextValue = {
  toast: (input: ToastInput) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    container: string;
    bar: string;
    iconWrap: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    container: "border-primary/30 bg-card text-foreground",
    bar: "bg-primary",
    iconWrap: "bg-accent text-primary",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-red-300 bg-card text-foreground",
    bar: "bg-red-600",
    iconWrap: "bg-red-50 text-red-600",
    Icon: AlertCircle,
  },
  info: {
    container: "border-teal-300/70 bg-card text-foreground",
    bar: "bg-teal-600",
    iconWrap: "bg-teal-50 text-teal-700",
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "success", durationMs = 4500 }: ToastInput) => {
      const id = nextToastId++;
      setItems((prev) => [...prev.slice(-3), { id, title, description, variant, durationMs }]);
      window.setTimeout(() => {
        dismiss(id);
      }, durationMs);
    },
    [dismiss],
  );

  const success = useCallback(
    (title: string, description?: string) => toast({ title, description, variant: "success" }),
    [toast],
  );
  const error = useCallback(
    (title: string, description?: string) =>
      toast({ title, description, variant: "error", durationMs: 6000 }),
    [toast],
  );
  const info = useCallback(
    (title: string, description?: string) => toast({ title, description, variant: "info" }),
    [toast],
  );

  return (
    <ToastContext.Provider value={{ toast, success, error, info }}>
      {children}

      {/* Floating toast stack (bottom-right on desktop, top-center friendly width on mobile) */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
      >
        {items.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          const Icon = style.Icon;
          return (
            <div
              key={item.id}
              role={item.variant === "error" ? "alert" : "status"}
              className={`tour-toast-enter pointer-events-auto relative overflow-hidden rounded-xl border shadow-lg backdrop-blur-sm ${style.container}`}
            >
              <div className="flex items-start gap-3 p-3.5 pr-9">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.iconWrap}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug">{item.title}</p>
                  {item.description && (
                    <p className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Close notification"
                  className="absolute right-2.5 top-2.5 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Subtle auto-dismiss countdown bar */}
              <div className="h-1 w-full bg-muted/60">
                <div
                  className={`tour-toast-progress h-full ${style.bar}`}
                  style={{ animationDuration: `${item.durationMs}ms` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return ctx;
}
