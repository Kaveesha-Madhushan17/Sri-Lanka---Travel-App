// /culture — Sri Lankan culture, temple dress code, Buddha image rules, and Poya days.
import type { Metadata } from "next";
import { Landmark } from "lucide-react";

import { ArticleList } from "@/components/article-section-view";
import { getArticles } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Culture & Etiquette in Sri Lanka — Tour Sri",
  description:
    "Temple dress code, Buddha image photography rules, Poya full-moon days, shoes-off customs and local greetings.",
};

export default async function CulturePage() {
  const articles = await getArticles("culture");

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
          <Landmark className="h-4 w-4" />
          Respectful Travel
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Culture &amp; Etiquette
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Simple cultural rules every first-time visitor should know before entering temples,
          visiting on Poya days, or greeting locals.
        </p>
      </header>

      <ArticleList articles={articles} />
    </div>
  );
}
