// Shared article list component used on /culture, /essentials, and /getting-around.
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
    <div className="space-y-6">
      {/* Quick-jump navigation pills */}
      <nav aria-label="Article jump links" className="flex flex-wrap gap-2">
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

      {/* Full article cards */}
      <div className="grid gap-6">
        {articles.map((article) => (
          <Card key={article.slug} id={article.slug} className="scroll-mt-20 overflow-hidden">
            {article.cover_image_url && (
              <div className="aspect-[16/7] w-full overflow-hidden bg-muted">
                <img
                  src={article.cover_image_url}
                  alt={article.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <CardHeader className="pb-3">
              <CardTitle className="text-xl">{article.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <MarkdownContent content={article.content} />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
