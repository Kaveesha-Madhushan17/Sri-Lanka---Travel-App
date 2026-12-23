// Reusable card for displaying a destination summary on the home and /destinations pages.
import Link from "next/link";
import { MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlaceSummary } from "@/lib/api/client";

export function PlaceCard({ place }: { place: PlaceSummary }) {
  return (
    <Link href={`/destinations/${place.slug}`} className="group block h-full">
      <Card className="flex h-full flex-col overflow-hidden rounded-2xl border-border/80 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg">
        {/* aspect-[16/10] reserves space before the image loads, preventing layout shift (CLS). */}
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
          {place.cover_image_url ? (
            <>
              <img
                src={place.cover_image_url}
                alt={place.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-95"
              />
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              {place.name}
            </div>
          )}
          <div className="absolute bottom-2.5 left-3 flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <MapPin className="h-3 w-3 shrink-0" />
            <span>{place.region.name}</span>
          </div>
        </div>

        <CardHeader className="pb-2">
          <CardTitle className="font-display text-lg font-semibold leading-snug transition-colors group-hover:text-primary">
            {place.name}
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col justify-between gap-4">
          <p className="text-sm leading-relaxed text-muted-foreground">{place.short_description}</p>
          <div className="flex flex-wrap gap-1.5">
            {place.categories.map((cat) => (
              <Badge key={cat.slug} variant="secondary" className="text-[11px]">
                {cat.name}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
