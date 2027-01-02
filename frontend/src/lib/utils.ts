import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind class names, letting later classes override earlier ones (used by shadcn/ui). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Guard external links against `javascript:` / `data:` XSS URLs.
 * Only permits explicit `http:` or `https:` URLs; returns null otherwise.
 */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Guard post-login redirects against Open Redirects (e.g. `?next=//evil.com` or `/?next=/\evil.com`).
 * Allows only relative same-origin paths starting with a single `/`.
 */
export function safeInternalPath(
  path: string | null | undefined,
  fallback = "/my-trips",
): string {
  if (!path) return fallback;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}
