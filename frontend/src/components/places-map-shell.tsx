"use client";
// Client wrapper that loads the Leaflet map with `ssr: false` and renders
// category filter buttons synced with the `/map?category=...` query string.

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import type { CategoryOut, PlaceSummary } from "@/lib/api/client";
import { CATEGORY_COLORS } from "@/lib/constants";

// Dynamic import with `ssr: false` prevents Next.js from evaluating Leaflet on the server.
const PlacesMap = dynamic(() => import("@/components/places-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[620px] w-full items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
      Loading interactive map of Sri Lanka…
    </div>
  ),
});

export function PlacesMapShell({
  places,
  categories,
  selectedCategory,
}: {
  places: PlaceSummary[];
  categories: CategoryOut[];
  selectedCategory?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function setCategory(slug?: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (slug) {
      next.set("category", slug);
    } else {
      next.delete("category");
    }
    const qs = next.toString();
    router.push(qs ? `/map?${qs}` : "/map");
  }

  return (
    <div className="space-y-4">
      {/* Category filter bar + colour legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter map by category">
          <Button
            type="button"
            size="sm"
            variant={!selectedCategory ? "default" : "outline"}
            onClick={() => setCategory(undefined)}
          >
            All ({places.length})
          </Button>
          {categories.map((cat) => {
            const active = selectedCategory === cat.slug;
            const dotColor = CATEGORY_COLORS[cat.slug] ?? "#1f6f4a";
            return (
              <Button
                key={cat.slug}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setCategory(active ? undefined : cat.slug)}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/80"
                  style={{ backgroundColor: dotColor }}
                  aria-hidden="true"
                />
                {cat.name}
              </Button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Click any marker to see details and open its destination page.
        </p>
      </div>

      <PlacesMap places={places} />
    </div>
  );
}
