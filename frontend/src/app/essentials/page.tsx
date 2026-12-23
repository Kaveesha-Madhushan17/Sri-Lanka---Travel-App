// /essentials — ETA visa, money/ATMs, SIM cards, emergency numbers, and safety.
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

import { ArticleList } from "@/components/article-section-view";
import { getArticles } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Sri Lanka Travel Essentials — Tour Sri",
  description:
    "ETA tourist visa, Sri Lankan Rupees and ATMs, Dialog/Mobitel SIM cards, emergency numbers and safety tips.",
};

export default async function EssentialsPage() {
  const articles = await getArticles("essentials");

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
          <ShieldCheck className="h-4 w-4" />
          Before You Go
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Travel Essentials
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Everything practical you need to sort out before landing — visa, cash and ATMs, airport
          SIM cards, emergency hotlines and health/safety basics.
        </p>
      </header>

      <ArticleList articles={articles} />
    </div>
  );
}
