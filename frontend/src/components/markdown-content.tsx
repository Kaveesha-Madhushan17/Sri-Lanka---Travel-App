// Lightweight, XSS-safe Markdown renderer (returns pure React elements — never innerHTML).
// Supports headings (###), bullet lists (- ), bold (**...**), italic (*...*), and inline code (`...`).

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const pattern = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    if (part.startsWith("***") && part.endsWith("***")) {
      return (
        <strong key={idx} className="italic font-semibold text-foreground">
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
        <code key={idx} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownContent({ content }: { content: string }) {
  const blocks = content.trim().split(/\n\n+/);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-foreground/90">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        const first = lines[0].trim();

        // Section heading + optional bullet lines right underneath
        if (first.startsWith("### ")) {
          const rest = lines.slice(1).filter((l) => l.trim().startsWith("- "));
          return (
            <div key={i} className="space-y-2 pt-1">
              <h3 className="text-base font-semibold text-primary">{first.slice(4)}</h3>
              {rest.length > 0 && (
                <ul className="list-disc space-y-1.5 pl-5">
                  {rest.map((item, j) => (
                    <li key={j}>{renderInline(item.trim().slice(2))}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        }

        // Pure bullet list block
        if (lines.every((l) => l.trim().startsWith("- "))) {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5">
              {lines.map((item, j) => (
                <li key={j}>{renderInline(item.trim().slice(2))}</li>
              ))}
            </ul>
          );
        }

        return <p key={i}>{renderInline(block)}</p>;
      })}
    </div>
  );
}
