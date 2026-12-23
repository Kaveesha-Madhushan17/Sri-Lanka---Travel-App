// Lightweight, XSS-safe Markdown renderer (returns pure React elements — never innerHTML).
// Supports headings (##, ###), bullet lists (- , * , • ), numbered lists (1. ),
// bold (**...**), italic (*...*), and inline code (`...`). Never drops lines.

import React from "react";

const BULLET_RE = /^\s*(?:[-*•])\s+(.*)$/;
const ORDERED_RE = /^\s*\d+\.\s+(.*)$/;
const HEADING_RE = /^(#{1,4})\s+(.*)$/;

function renderInline(text: string): React.ReactNode[] {
  const pattern = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    if (part.startsWith("***") && part.endsWith("***")) {
      return (
        <strong key={idx} className="font-semibold italic text-foreground">
          {part.slice(3, -3)}
        </strong>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownContent({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").trim().split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Heading (## / ### / ####)
    const headingMatch = trimmed.match(HEADING_RE);
    if (headingMatch) {
      nodes.push(
        <h3 key={`h-${i}`} className="pt-1 text-base font-semibold text-primary">
          {renderInline(headingMatch[2])}
        </h3>,
      );
      i++;
      continue;
    }

    // Unordered bullet list (- , * , • )
    if (BULLET_RE.test(raw)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && BULLET_RE.test(lines[i])) {
        const m = lines[i].match(BULLET_RE);
        if (m) items.push(m[1]);
        i++;
      }
      nodes.push(
        <ul key={`ul-${start}`} className="list-disc space-y-1.5 pl-5">
          {items.map((item, j) => (
            <li key={j}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (1. , 2. )
    if (ORDERED_RE.test(raw)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && ORDERED_RE.test(lines[i])) {
        const m = lines[i].match(ORDERED_RE);
        if (m) items.push(m[1]);
        i++;
      }
      nodes.push(
        <ol key={`ol-${start}`} className="list-decimal space-y-1.5 pl-5">
          {items.map((item, j) => (
            <li key={j}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph (merge consecutive plain lines until blank/heading/list)
    const paraLines: string[] = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !HEADING_RE.test(lines[i].trim()) &&
      !BULLET_RE.test(lines[i]) &&
      !ORDERED_RE.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    nodes.push(<p key={`p-${start}`}>{renderInline(paraLines.join(" "))}</p>);
  }

  return <div className="space-y-2.5 text-sm leading-relaxed text-foreground/90">{nodes}</div>;
}
