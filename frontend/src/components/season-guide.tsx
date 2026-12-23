"use client";
// Interactive Season Guide: select any month (1–12) to see which Sri Lankan
// regions/coasts have the best weather and filter places for that month.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CloudRain, Sun } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RegionOut } from "@/lib/api/client";
import { MONTHS } from "@/lib/constants";

function getMonsoonNote(month: number): string {
  if (month >= 5 && month <= 9) {
    return "South-West ('Yala') monsoon season (May–Sep): the East Coast, Jaffna & Cultural Triangle are dry and sunny, while the South/West coasts and hills see more rain.";
  }
  if (month === 10 || month === 11) {
    return "Inter-monsoon & North-East ('Maha') monsoon onset (Oct–Nov): brief heavy showers can occur island-wide; mornings are usually clearest.";
  }
  return "Dry season in the South, West & Hill Country (Dec–Apr): calm seas for South/West beaches and whale watching in Mirissa, plus clear mountain mornings.";
}

export function SeasonGuide({
  regions,
  selectedMonth,
}: {
  regions: RegionOut[];
  selectedMonth?: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Default to the URL's month filter if set, or August (month 8) as an example preview
  const activeMonth = selectedMonth ?? 8;
  const activeMonthName = MONTHS.find((m) => m.value === activeMonth)?.name ?? "August";

  const bestRegions = regions.filter((r) => r.best_months.includes(activeMonth));
  const offSeasonRegions = regions.filter((r) => !r.best_months.includes(activeMonth));

  function selectMonth(month: number) {
    const next = new URLSearchParams(searchParams.toString());
    if (selectedMonth === month) {
      next.delete("month");
    } else {
      next.set("month", String(month));
    }
    const qs = next.toString();
    router.push(qs ? `/destinations?${qs}` : "/destinations");
  }

  return (
    <Card className="border-primary/25 bg-accent/30">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Sun className="h-5 w-5 text-primary" />
            Sri Lanka Season Guide — Best Regions by Month
          </CardTitle>
          {selectedMonth && (
            <Badge variant="default">Filtering places for {activeMonthName}</Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Sri Lanka has two opposite monsoons, meaning there is always a sunny coast. Pick a month
          to filter destinations and see which regions have the best weather:
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* 12 month buttons */}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12" role="group" aria-label="Select travel month">
          {MONTHS.map((m) => {
            const isSelectedInUrl = selectedMonth === m.value;
            const isPreviewed = activeMonth === m.value;
            return (
              <Button
                key={m.value}
                type="button"
                size="sm"
                variant={isSelectedInUrl ? "default" : isPreviewed ? "outline" : "ghost"}
                className={isPreviewed && !isSelectedInUrl ? "border-primary font-semibold text-primary" : ""}
                onClick={() => selectMonth(m.value)}
              >
                {m.short}
              </Button>
            );
          })}
        </div>

        {/* Monsoon explanation banner */}
        <p className="rounded-lg border bg-background/80 px-4 py-3 text-sm text-foreground">
          <span className="font-semibold text-primary">{activeMonthName}:</span>{" "}
          {getMonsoonNote(activeMonth)}
        </p>

        {/* Recommended vs off-season regions for the active month */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-lg border bg-card p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <Sun className="h-4 w-4" />
              Best regions in {activeMonthName} ({bestRegions.length})
            </h3>
            {bestRegions.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {bestRegions.map((reg) => (
                  <li key={reg.slug} className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-medium">{reg.name}</span>
                      <p className="text-xs text-muted-foreground">{reg.description}</p>
                    </div>
                    <Link
                      href={`/destinations?region=${reg.slug}&month=${activeMonth}`}
                      className="shrink-0 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      View places →
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                Inter-monsoon transition month — pack rain gear and plan morning outdoor activities.
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-lg border bg-card/60 p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              <CloudRain className="h-4 w-4" />
              Wetter / off-peak in {activeMonthName} ({offSeasonRegions.length})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {offSeasonRegions.map((reg) => (
                <Badge key={reg.slug} variant="outline">
                  {reg.name}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Still possible to visit (often quieter and greener), but expect heavier showers or
              rougher seas on beach coasts.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
