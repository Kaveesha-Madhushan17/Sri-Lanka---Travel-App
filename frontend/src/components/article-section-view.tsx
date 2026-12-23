// Shared editorial article reading layout used on /culture, /essentials, and /getting-around.
// Features a sticky Table of Contents sidebar on desktop + clean quick-jump pills on mobile.
import { BookOpen } from "lucide-react";

import { MarkdownContent } from "@/components/markdown-content";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ArticleOut } from "@/lib/api/client";

export function ArticleList({ articles }: { articles: ArticleOut[] }) {
  if (articles.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          No articles seeded yet. Run{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">
            docker compose exec backend python scripts/seed.py
          </code>
          .
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-12">
      {/* Desktop Sticky Table of Contents */}
      <aside className="hidden lg:sticky lg:top-24 lg:col-span-3 lg:block">
        <Card className="p-4">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            <BookOpen className="h-3.5 w-3.5" />
            In this guide
          </p>
          <nav aria-label="Article table of contents" className="space-y-1">
            {articles.map((article, idx) => (
              <a
                key={article.slug}
                href={`#${article.slug}`}
                className="flex items-start gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-primary"
              >
                <span className="shrink-0 font-mono text-[10px] text-primary/70">
                  0{idx + 1}
                </span>
                <span className="leading-snug">{article.title}</span>
              </a>
            ))}
          </nav>
        </Card>
      </aside>

      {/* Mobile quick-jump pills */}
      <nav aria-label="Article jump links" className="flex flex-wrap gap-2 lg:hidden">
        {articles.map((article) => (
          <a key={article.slug} href={`#${article.slug}`}>
            <Badge
              variant="secondary"
              className="cursor-pointer px-3 py-1 hover:bg-primary hover:text-primary-foreground"
            >
              {article.title}
            </Badge>
          </a>
        ))}
      </nav>

      {/* Editorial Article Cards */}
      <div className="space-y-6 lg:col-span-9">
        {articles.map((article, idx) => (
          <Card key={article.slug} id={article.slug} className="scroll-mt-24 overflow-hidden">
            {article.cover_image_url && (
              <div className="relative aspect-[16/6] w-full overflow-hidden bg-muted">
                <img
                  src={article.cover_image_url}
                  alt={article.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent"
                />
              </div>
            )}
            <CardHeader className="pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                Guide 0{idx + 1}
              </p>
              <CardTitle className="text-2xl">{article.title}</CardTitle>
            </CardHeader>
            <CardContent className="leading-relaxed">
              <MarkdownContent content={article.content} />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
