// /destinations/[slug] — Ceylon Sanctuary editorial detail page for a single place.
// Cinematic dark-emerald header banner + floating practical info strip + live Open-Meteo weather + tips.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock, Lightbulb, MapPin, Sparkles, Ticket } from "lucide-react";

import { FavouriteButton } from "@/components/favourite-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WeatherWidget } from "@/components/weather-widget";
import { getPlaceBySlug } from "@/lib/api/client";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const place = await getPlaceBySlug(slug);
  if (!place) {
    return { title: "Place not found — Tour Sri" };
  }
  return {
    title: `${place.name} — Tour Sri`,
    description: place.short_description,
  };
}

function formatForeignFee(usd: number | null): string {
  if (usd === null) return "Free / check locally";
  if (usd === 0) return "Free";
  return `$${usd} USD`;
}

function formatLocalFee(lkr: number | null): string {
  if (lkr === null) return "Free / check locally";
  if (lkr === 0) return "Free";
  return `LKR ${lkr.toLocaleString()}`;
}

export default async function PlaceDetailPage({ params }: Props) {
  const { slug } = await params;
  const place = await getPlaceBySlug(slug);

  if (!place) {
    notFound();
  }

  return (
    <article>
      {/* Editorial Dark-Emerald Hero Banner */}
      <header className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-[#0b2318] via-[#133c29] to-[#0a1d14] text-white">
        {place.cover_image_url && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <img
              src={place.cover_image_url}
              alt=""
              className="h-full w-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#081911] via-[#0b2418]/80 to-[#081911]/65" />
          </div>
        )}

        <div className="relative mx-auto max-w-5xl space-y-6 px-4 pb-16 pt-8 sm:px-6 sm:pb-20">
          <Link
            href="/destinations"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-sm transition-colors hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All destinations
          </Link>

          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-3xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-amber-200/95">
                <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.18em]">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  {place.region.name}
                </span>
                <span className="text-white/40">·</span>
                <span className="font-mono text-white/80">
                  {place.latitude.toFixed(4)}° N, {place.longitude.toFixed(4)}° E
                </span>
              </div>

              <h1 className="font-display text-3xl font-semibold leading-[1.06] tracking-tight sm:text-5xl">
                {place.name}
              </h1>

              <p className="text-base leading-relaxed text-emerald-50/85 sm:text-lg">
                {place.short_description}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {place.categories.map((cat) => (
                  <span
                    key={cat.slug}
                    className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-200 ring-1 ring-amber-300/30"
                  >
                    {cat.name}
                  </span>
                ))}
                {place.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-xs text-white/85"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="shrink-0">
              <FavouriteButton placeId={place.id} slug={place.slug} />
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 px-4 pb-16 sm:px-6">
        {/* Floating Practical Info Strip overlapping hero banner */}
        <section
          aria-label="Practical information"
          className="-mt-10 relative z-10 grid gap-4 sm:grid-cols-3"
        >
          <Card className="shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Ticket className="h-4 w-4 text-primary" />
                Entry fee
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>
                <span className="font-semibold text-primary">Foreign:</span>{" "}
                <span className="font-medium">{formatForeignFee(place.entry_fee_foreign_usd)}</span>
              </p>
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Local:</span>{" "}
                {formatLocalFee(place.entry_fee_local_lkr)}
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Calendar className="h-4 w-4 text-primary" />
                Best time to visit
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm font-medium">{place.best_time_to_visit}</CardContent>
          </Card>

          <Card className="shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Clock className="h-4 w-4 text-primary" />
                Recommended duration
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm font-medium">
              {place.recommended_duration_hours
                ? `About ${place.recommended_duration_hours} hours`
                : "Flexible"}
            </CardContent>
          </Card>
        </section>

        {/* Cover Photography Showcase */}
        {place.cover_image_url && (
          <div className="aspect-[16/9] w-full overflow-hidden rounded-2xl border bg-muted shadow-sm">
            <img
              src={place.cover_image_url}
              alt={place.images[0]?.alt_text ?? place.name}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {/* Live Weather Widget */}
        <WeatherWidget lat={place.latitude} lng={place.longitude} placeName={place.name} />

        {/* Editorial Story + Practical Tips */}
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="space-y-3 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Destination Story
            </p>
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">
              About {place.name}
            </h2>
            <p className="text-base leading-relaxed text-foreground/90">{place.description}</p>

            <div className="pt-4">
              <Button asChild variant="gold" className="rounded-full">
                <Link href="/plan">
                  <Sparkles className="h-4 w-4" />
                  Plan a trip including {place.name}
                </Link>
              </Button>
            </div>
          </section>

          {place.tips.length > 0 && (
            <aside className="lg:col-span-5">
              <Card className="border-amber-500/30 bg-accent/45">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Lightbulb className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    Practical local tips
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2.5 text-sm leading-relaxed">
                    {place.tips.map((tip) => (
                      <li key={tip} className="flex items-start gap-2.5">
                        <span
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </aside>
          )}
        </div>
      </div>
    </article>
  );
}
