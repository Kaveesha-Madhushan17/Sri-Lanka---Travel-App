// /food — Sri Lankan food guide with spice levels (1–5) and where to try each dish.
import type { Metadata } from "next";
import { Flame, MapPin, UtensilsCrossed } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getFoods } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Sri Lankan Food Guide — Tour Sri",
  description:
    "Discover rice & curry, kottu roti, hoppers, string hoppers, lamprais, pol sambol and wood apple juice with spice levels.",
};

const SPICE_LABELS: Record<number, string> = {
  1: "Mild / Sweet",
  2: "Gentle",
  3: "Medium Spice",
  4: "Spicy",
  5: "Very Spicy",
};

function SpiceMeter({ level }: { level: number }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`Spice level ${level} out of 5`}>
      <span className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <Flame
            key={n}
            className={`h-3.5 w-3.5 ${
              n <= level ? "fill-orange-500 text-orange-600" : "text-muted-foreground/30"
            }`}
          />
        ))}
      </span>
      <Badge variant="outline" className="text-[11px] font-normal">
        {SPICE_LABELS[level] ?? `Level ${level}`}
      </Badge>
    </div>
  );
}

export default async function FoodPage() {
  const foods = await getFoods();

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
          <UtensilsCrossed className="h-4 w-4" />
          Taste of Sri Lanka
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Sri Lankan Food Guide
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Must-try local dishes and drinks, honest spice ratings (1–5), and where to find the best
          plates across the island.
        </p>
      </header>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {foods.map((food) => (
          <Card key={food.slug} className="flex h-full flex-col overflow-hidden">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
              {food.cover_image_url ? (
                <img
                  src={food.cover_image_url}
                  alt={food.name}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  {food.name}
                </div>
              )}
            </div>

            <CardHeader className="space-y-2 pb-2">
              <CardTitle className="text-lg">{food.name}</CardTitle>
              <SpiceMeter level={food.spice_level} />
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4 text-sm">
              <p className="text-muted-foreground">{food.description}</p>
              <div className="rounded-lg bg-accent/40 p-3 text-xs">
                <p className="mb-1 flex items-center gap-1 font-semibold text-primary">
                  <MapPin className="h-3.5 w-3.5" />
                  Where to try
                </p>
                <p className="text-foreground/90">{food.where_to_try}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
