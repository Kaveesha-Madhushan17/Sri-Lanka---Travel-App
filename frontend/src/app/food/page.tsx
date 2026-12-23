// /food — Sri Lankan food guide with Ceylon Sanctuary editorial cards & spice meter (1–5).
import type { Metadata } from "next";
import { Flame, MapPin } from "lucide-react";

import { PageHero } from "@/components/page-hero";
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
    <div className="flex items-center gap-2" aria-label={`Spice level ${level} out of 5`}>
      <span className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <Flame
            key={n}
            className={`h-3.5 w-3.5 ${
              n <= level ? "fill-amber-500 text-orange-600 dark:text-amber-400" : "text-muted-foreground/25"
            }`}
          />
        ))}
      </span>
      <Badge variant="gold" className="text-[11px] font-medium">
        {SPICE_LABELS[level] ?? `Level ${level}`}
      </Badge>
    </div>
  );
}

export default async function FoodPage() {
  const foods = await getFoods();

  return (
    <div>
      <PageHero
        eyebrow="Culinary Heritage"
        sinhalaTag="දේශීය ආහාර"
        title="Sri Lankan Food Guide"
        subtitle="From fragrant clay-pot rice & curry and sizzling street-side kottu to crispy egg hoppers and king coconut — with honest spice ratings and where to try each dish."
        backgroundImage="/scenes/mirissa.jpg"
        stats={[`${foods.length} Iconic Dishes & Drinks`, "Honest 1–5 Spice Ratings", "Local Dining Picks"]}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {foods.map((food) => (
            <Card
              key={food.slug}
              className="group flex h-full flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
                {food.cover_image_url ? (
                  <>
                    <img
                      src={food.cover_image_url}
                      alt={food.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent"
                    />
                  </>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    {food.name}
                  </div>
                )}
              </div>

              <CardHeader className="space-y-2 pb-2">
                <CardTitle className="text-xl">{food.name}</CardTitle>
                <SpiceMeter level={food.spice_level} />
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-4 text-sm">
                <p className="leading-relaxed text-muted-foreground">{food.description}</p>
                <div className="rounded-xl border border-amber-500/20 bg-accent/50 p-3.5 text-xs">
                  <p className="mb-1 flex items-center gap-1 font-semibold text-primary">
                    <MapPin className="h-3.5 w-3.5" />
                    Where to try
                  </p>
                  <p className="leading-relaxed text-foreground/90">{food.where_to_try}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
