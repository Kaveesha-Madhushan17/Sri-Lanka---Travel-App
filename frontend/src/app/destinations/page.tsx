// /destinations — Searchable & filterable list of Sri Lanka destinations, plus the Season Guide.
// Filter state lives in the URL query string (?q=&category=&region=&month=) so links are shareable.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Map } from "lucide-react";

import { DestinationFilters } from "@/components/destination-filters";
import { PlaceCard } from "@/components/place-card";
import { SeasonGuide } from "@/components/season-guide";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCategories, getPlaces, getRegions } from "@/lib/api/client";
import { MONTHS } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Destinations & Season Guide — Tour Sri",
  description:
    "Search and filter Sri Lanka destinations by keyword, category, region and best travel month.",
};

type SearchParams = Promise<{
  q?: string;
  category?: string;
  region?: string;
  month?: string;
}>;

export default async function DestinationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const raw = await searchParams;
  const q = raw.q?.trim() || undefined;
  const category = raw.category?.trim() || undefined;
  const region = raw.region?.trim() || undefined;
  const parsedMonth = raw.month ? Number(raw.month) : undefined;
  const month =
    parsedMonth && Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
      ? parsedMonth
      : undefined;

  const [placesList, regions, categories] = await Promise.all([
    getPlaces({ q, category, region, month, limit: 50 }),
    getRegions(),
    getCategories(),
  ]);

  const monthName = month ? MONTHS.find((m) => m.value === month)?.name : undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
            Destinations in Sri Lanka
          </h1>
          <p className="max-w-2xl text-muted-foreground">
            Search across names, descriptions and tags, or filter by category, region and travel
            month.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={category ? `/map?category=${category}` : "/map"}>
            <Map className="h-4 w-4" />
            View on interactive map
          </Link>
        </Button>
      </header>

      {/* URL-synced search bar & filters */}
      <Suspense fallback={null}>
        <DestinationFilters
          categories={categories}
          regions={regions}
          initialQuery={q}
          initialCategory={category}
          initialRegion={region}
          initialMonth={month}
        />
      </Suspense>

      {/* Matching destinations grid */}
      <section aria-labelledby="results-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="results-heading" className="text-xl font-semibold">
            {placesList.total} {placesList.total === 1 ? "place" : "places"} found
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {q && <Badge variant="secondary">Query: &ldquo;{q}&rdquo;</Badge>}
            {category && (
              <Badge variant="secondary">
                Category: {categories.find((c) => c.slug === category)?.name ?? category}
              </Badge>
            )}
            {region && (
              <Badge variant="secondary">
                Region: {regions.find((r) => r.slug === region)?.name ?? region}
              </Badge>
            )}
            {monthName && <Badge variant="secondary">Best in: {monthName}</Badge>}
          </div>
        </div>

        {placesList.items.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {placesList.items.map((place) => (
              <PlaceCard key={place.slug} place={place} />
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="font-medium">No destinations matched those filters.</p>
              <p className="max-w-md text-sm text-muted-foreground">
                {q && (category || region || month)
                  ? `Your search "${q}" is currently narrowed by active category, region, or month filters.`
                  : "Try clearing one of the filters or picking a different travel month in the Season Guide below."}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {q && (category || region || month) && (
                  <Button asChild size="sm">
                    <Link href={`/destinations?q=${encodeURIComponent(q)}`}>
                      Search &ldquo;{q}&rdquo; across all places
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline" size="sm">
                  <Link href="/destinations">Reset all filters</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Interactive Season Guide */}
      <Suspense fallback={null}>
        <SeasonGuide regions={regions} selectedMonth={month} />
      </Suspense>
    </div>
  );
}
