"use client";
// Filterable Sri Lanka travel routes comparison table (Train, Bus, Car).

import { useState } from "react";
import { Bus, Car, Clock, TrainFront } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { TravelRouteOut } from "@/lib/api/client";

const MODES = [
  { key: "all", label: "All modes" },
  { key: "train", label: "Train" },
  { key: "bus", label: "Bus" },
  { key: "car", label: "Car / Driver" },
] as const;

function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function ModeBadge({ mode }: { mode: string }) {
  const Icon = mode === "train" ? TrainFront : mode === "bus" ? Bus : Car;
  return (
    <Badge variant="secondary" className="gap-1 capitalize">
      <Icon className="h-3.5 w-3.5 text-primary" />
      {mode}
    </Badge>
  );
}

export function RoutesExplorer({ routes }: { routes: TravelRouteOut[] }) {
  const [selectedMode, setSelectedMode] = useState<string>("all");

  const filtered =
    selectedMode === "all" ? routes : routes.filter((r) => r.mode === selectedMode);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter routes by transport mode">
          {MODES.map((m) => (
            <Button
              key={m.key}
              type="button"
              size="sm"
              variant={selectedMode === m.key ? "default" : "outline"}
              onClick={() => setSelectedMode(m.key)}
            >
              {m.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Showing {filtered.length} routes · Approx. fares in LKR (verify locally before booking)
        </p>
      </div>

      {/* Desktop responsive table */}
      <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-sm md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-semibold">Route</th>
              <th scope="col" className="px-4 py-3 font-semibold">Mode</th>
              <th scope="col" className="px-4 py-3 font-semibold">Duration</th>
              <th scope="col" className="px-4 py-3 font-semibold">Approx. Cost</th>
              <th scope="col" className="px-4 py-3 font-semibold">Practical Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((route) => (
              <tr key={route.id} className="hover:bg-accent/25">
                <td className="whitespace-nowrap px-4 py-3.5 font-medium">
                  {route.from_location} → {route.to_location}
                </td>
                <td className="px-4 py-3.5">
                  <ModeBadge mode={route.mode} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDuration(route.duration_minutes)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 font-medium">
                  {route.approx_cost_lkr
                    ? `LKR ${route.approx_cost_lkr.toLocaleString()}`
                    : "Varies"}
                </td>
                <td className="px-4 py-3.5 text-muted-foreground">{route.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <div className="grid gap-3 md:hidden">
        {filtered.map((route) => (
          <Card key={route.id}>
            <CardContent className="space-y-2 p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {route.from_location} → {route.to_location}
                </span>
                <ModeBadge mode={route.mode} />
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDuration(route.duration_minutes)}
                </span>
                <span className="font-medium text-foreground">
                  {route.approx_cost_lkr
                    ? `~LKR ${route.approx_cost_lkr.toLocaleString()}`
                    : "Varies"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{route.notes}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
