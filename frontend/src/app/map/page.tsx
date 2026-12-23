// /map — Interactive map of Sri Lanka places with category-coloured markers.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Compass } from "lucide-react";

import { PageHero } from "@/components/page-hero";
import { PlacesMapShell } from "@/components/places-map-shell";
import { Button } from "@/components/ui/button";
import { getCategories, getPlaces } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Interactive Map of Sri Lanka — Tour Sri",
  description: "Explore all Sri Lanka destinations on an interactive OpenStreetMap map.",
};

type SearchParams = Promise<{ category?: string }>;

export default async function MapPage({ searchParams }: { searchParams: SearchParams }) {
  const { category } = await searchParams;
  const activeCategory = category?.trim() || undefined;

  const [placesList, categories] = await Promise.all([
    getPlaces({ category: activeCategory, limit: 100 }),
    getCategories(),
  ]);

  return (
    <div>
      <PageHero
        eyebrow="Island Cartography"
        sinhalaTag="සිතියම"
        title="Interactive Map of Sri Lanka"
        subtitle="Explore verified destinations across every coast and highland region. Filter by category or click any coloured pin to preview guides and fees."
        backgroundImage="/scenes/galle-fort.jpg"
        stats={[`${placesList.total} Mapped Destinations`, "OpenStreetMap Live", `${categories.length} Categories`]}
        actions={
          <Button
            asChild
            variant="outline"
            className="rounded-full border-white/35 bg-white/10 text-white backdrop-blur-md hover:bg-white hover:text-[#12261c]"
          >
            <Link href="/destinations">
              <Compass className="h-4 w-4" />
              Browse list view
            </Link>
          </Button>
        }
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Suspense fallback={null}>
          <PlacesMapShell
            places={placesList.items}
            categories={categories}
            selectedCategory={activeCategory}
          />
        </Suspense>
      </div>
    </div>
  );
}
