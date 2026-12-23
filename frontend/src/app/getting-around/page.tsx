// /getting-around — Main Sri Lanka train/bus/car routes + practical transport guides.
import type { Metadata } from "next";
import { TrainFront } from "lucide-react";

import { ArticleList } from "@/components/article-section-view";
import { RoutesExplorer } from "@/components/routes-explorer";
import { getArticles, getRoutes } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Getting Around Sri Lanka — Tour Sri",
  description:
    "Compare Sri Lanka's main train, bus and car routes with duration, LKR costs, tuk-tuk tips and PickMe/Uber advice.",
};

export default async function GettingAroundPage() {
  const [routes, articles] = await Promise.all([
    getRoutes(),
    getArticles("getting-around"),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-10">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
          <TrainFront className="h-4 w-4" />
          Transport Guide
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Getting Around Sri Lanka
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Compare scenic trains, expressway buses and private drivers across Sri Lanka&apos;s main
          travel corridors, plus honest advice on tuk-tuks, PickMe and Uber.
        </p>
      </header>

      <section aria-labelledby="routes-heading" className="space-y-4">
        <h2 id="routes-heading" className="text-2xl font-bold tracking-tight">
          Main intercity routes
        </h2>
        <RoutesExplorer routes={routes} />
      </section>

      <section aria-labelledby="tips-heading" className="space-y-4">
        <h2 id="tips-heading" className="text-2xl font-bold tracking-tight">
          Local transport tips
        </h2>
        <ArticleList articles={articles} />
      </section>
    </div>
  );
}
