// /culture — Sri Lankan culture, temple dress code, Buddha image rules, and Poya days.
import type { Metadata } from "next";

import { ArticleList } from "@/components/article-section-view";
import { PageHero } from "@/components/page-hero";
import { getArticles } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Culture & Etiquette in Sri Lanka — Tour Sri",
  description:
    "Temple dress code, Buddha image photography rules, Poya full-moon days, shoes-off customs and local greetings.",
};

export default async function CulturePage() {
  const articles = await getArticles("culture");

  return (
    <div>
      <PageHero
        eyebrow="Respectful Travel"
        sinhalaTag="සංස්කෘතිය සහ ආචාර ධර්ම"
        title="Culture & Etiquette"
        subtitle="Essential customs every thoughtful traveller should know before entering sacred temples, visiting on full-moon Poya days, or greeting locals."
        backgroundImage="/scenes/temple-of-the-tooth.jpg"
        stats={[`${articles.length} Cultural Guides`, "Temple Dress Code", "Poya Day Rules"]}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <ArticleList articles={articles} />
      </div>
    </div>
  );
}
