"use client";
// URL-synced search bar and filters for /destinations.
// Keeping state in the URL query string (?q=&category=&region=&month=) means
// filtered views can be bookmarked, shared by link, and rendered on the server.

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { CategoryOut, RegionOut } from "@/lib/api/client";
import { MONTHS } from "@/lib/constants";

type Props = {
  categories: CategoryOut[];
  regions: RegionOut[];
  initialQuery?: string;
  initialCategory?: string;
  initialRegion?: string;
  initialMonth?: number;
};

export function DestinationFilters({
  categories,
  regions,
  initialQuery = "",
  initialCategory = "",
  initialRegion = "",
  initialMonth,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(initialQuery);

  // Keep the controlled input in sync when the URL changes externally
  // (e.g. clicking "Reset all filters", Navbar links, or browser Back/Forward).
  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  function updateParams(updates: Record<string, string | undefined>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value && value.trim() !== "") {
        next.set(key, value.trim());
      } else {
        next.delete(key);
      }
    }
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `/destinations?${qs}` : "/destinations");
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    updateParams({ q: query });
  }

  function handleReset() {
    setQuery("");
    startTransition(() => {
      router.push("/destinations");
    });
  }

  const hasActiveFilters = Boolean(
    initialQuery || initialCategory || initialRegion || initialMonth,
  );

  return (
    <form
      action="/destinations"
      method="GET"
      onSubmit={handleSubmit}
      className="rounded-xl border bg-card p-5 shadow-sm"
    >
      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-foreground">
          Search &amp; filter destinations
        </legend>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Full-text search input */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="search-q" className="text-xs font-medium text-muted-foreground">
              Search name, description or tags
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="search-q"
                name="q"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. unesco, whales, surf, climb…"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
                className="min-h-12 w-full rounded-md border border-input bg-background pl-9 pr-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          {/* Category select */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filter-category" className="text-xs font-medium text-muted-foreground">
              Category
            </label>
            <select
              id="filter-category"
              name="category"
              value={initialCategory}
              onChange={(e) => updateParams({ q: query, category: e.target.value })}
              className="min-h-12 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Region select */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filter-region" className="text-xs font-medium text-muted-foreground">
              Region
            </label>
            <select
              id="filter-region"
              name="region"
              value={initialRegion}
              onChange={(e) => updateParams({ q: query, region: e.target.value })}
              className="min-h-12 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All regions</option>
              {regions.map((reg) => (
                <option key={reg.slug} value={reg.slug}>
                  {reg.name}
                </option>
              ))}
            </select>
          </div>

          {/* Travel month select */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filter-month" className="text-xs font-medium text-muted-foreground">
              Travel month (best weather)
            </label>
            <select
              id="filter-month"
              name="month"
              value={initialMonth ?? ""}
              onChange={(e) => updateParams({ q: query, month: e.target.value })}
              className="min-h-12 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Any month</option>
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Updating…" : "Search places"}
            </Button>
            {hasActiveFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                <X className="h-4 w-4" />
                Clear all filters
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Filters stay in the URL query string so you can share or bookmark this view.
          </p>
        </div>
      </fieldset>
    </form>
  );
}
