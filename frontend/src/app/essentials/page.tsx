// /essentials — ETA visa, money/ATMs, SIM cards, emergency numbers, and safety.
import type { Metadata } from "next";

import { ArticleList } from "@/components/article-section-view";
import { PageHero } from "@/components/page-hero";
import { getArticles } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Sri Lanka Travel Essentials — Tour Sri",
  description:
    "ETA tourist visa, Sri Lankan Rupees and ATMs, Dialog/Mobitel SIM cards, emergency numbers and safety tips.",
};

export default async function EssentialsPage() {
  const articles = await getArticles("essentials");

  return (
    <div>
      <PageHero
        eyebrow="Before You Land"
        sinhalaTag="අත්‍යවශ්‍ය තොරතුරු"
        title="Travel Essentials"
        subtitle="Everything practical to sort out before touchdown — ETA tourist visa, Sri Lankan Rupees & ATMs, airport SIM cards, emergency hotlines and safety basics."
        backgroundImage="/scenes/sigiriya.jpg"
        stats={[`${articles.length} Practical Briefings`, "Visa & Money", "SIMs & Safety"]}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <ArticleList articles={articles} />
      </div>
    </div>
  );
}
