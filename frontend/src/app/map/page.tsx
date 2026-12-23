// /map — Interactive map of Sri Lanka places with category-coloured markers.
import type { Metadata } from "next";
import { Suspense } from "react";

import { PlacesMapShell } from "@/components/places-map-shell";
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
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Interactive Map of Sri Lanka
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          All {placesList.total} destinations plotted with OpenStreetMap. Filter by category or
          click any coloured marker to view its summary and open the full guide.
        </p>
      </header>

      <Suspense fallback={null}>
        <PlacesMapShell
          places={placesList.items}
          categories={categories}
          selectedCategory={activeCategory}
        />
      </Suspense>
    </div>
  );
}

