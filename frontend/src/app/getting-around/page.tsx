// /getting-around — Main Sri Lanka train/bus/car routes + practical transport guides.
import type { Metadata } from "next";

import { ArticleList } from "@/components/article-section-view";
import { PageHero } from "@/components/page-hero";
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
    <div>
      <PageHero
        eyebrow="Island Transport"
        sinhalaTag="ප්‍රවාහන මාර්ග"
        title="Getting Around Sri Lanka"
        subtitle="Compare scenic hill-country trains, expressway buses and private drivers across Sri Lanka's main corridors, plus practical advice on tuk-tuks, PickMe and Uber."
        backgroundImage="/scenes/nine-arch-bridge.jpg"
        stats={[`${routes.length} Verified Routes`, "Train · Bus · Private Car", `${articles.length} Local Guides`]}
      />

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6">
        <section aria-labelledby="routes-heading" className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Intercity Corridors
            </p>
            <h2 id="routes-heading" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Main intercity routes
            </h2>
          </div>
          <RoutesExplorer routes={routes} />
        </section>

        <section aria-labelledby="tips-heading" className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Practical Advice
            </p>
            <h2 id="tips-heading" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Local transport tips
            </h2>
          </div>
          <ArticleList articles={articles} />
        </section>
      </div>
    </div>
  );
}
