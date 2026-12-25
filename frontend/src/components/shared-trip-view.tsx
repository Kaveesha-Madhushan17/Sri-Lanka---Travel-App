"use client";
// Interactive Client view for public shareable itineraries (`/trips/[share_token]`).
// Renders route map, budget breakdown, full day-by-day schedule, postcard studio, and print-to-PDF.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import {
  BedDouble,
  Calendar,
  ExternalLink,
  Image as ImageIcon,
  MapPin,
  Printer,
  Share2,
  Sparkles,
  TrainFront,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

import { PageHero } from "@/components/page-hero";
import { useToast } from "@/components/toast-provider";
import { TripPostcardModal } from "@/components/trip-postcard-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SharedItineraryOut } from "@/lib/api/client";
import { DAY_COLORS, MONTHS } from "@/lib/constants";

const ItineraryMap = dynamic(() => import("@/components/itinerary-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center rounded-2xl border bg-muted text-sm text-muted-foreground">
      Loading shared route map…
    </div>
  ),
});

export function SharedTripView({ shared }: { shared: SharedItineraryOut }) {
  const { success: toastSuccess } = useToast();
  const [postcardOpen, setPostcardOpen] = useState(false);
  const [mapDay, setMapDay] = useState<number | "all">("all");
  const { plan } = shared;
  const monthName = MONTHS.find((m) => m.value === plan.month)?.name ?? `Month ${plan.month}`;

  async function copyCurrentUrl() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toastSuccess("Link copied!", "Send this public trip link to friends or family.");
    } catch {
      toastSuccess("Share link ready", window.location.href);
    }
  }

  return (
    <div>
      <PageHero
        eyebrow={`Shared Itinerary · by ${shared.owner_name}`}
        sinhalaTag="බෙදාගත් චාරිකා සැලැස්ම"
        title={shared.title}
        subtitle={plan.summary}
        backgroundImage="/scenes/nine-arch-bridge.jpg"
        stats={[
          `${plan.days} Days`,
          `${monthName} · From ${plan.start_city}`,
          `${plan.budget.toUpperCase()} Tier`,
          `Est. $${Math.round(plan.budget_breakdown.total_usd).toLocaleString()} USD`,
        ]}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Button
              type="button"
              variant="gold"
              size="sm"
              className="rounded-full"
              onClick={() => setPostcardOpen(true)}
            >
              <ImageIcon className="h-4 w-4" />
              Postcard
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={copyCurrentUrl}
              className="rounded-full border-white/35 bg-white/10 text-white backdrop-blur-md hover:bg-white hover:text-[#12261c]"
            >
              <Share2 className="h-4 w-4" />
              Copy Link
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="rounded-full border-white/35 bg-white/10 text-white backdrop-blur-md hover:bg-white hover:text-[#12261c]"
            >
              <Printer className="h-4 w-4" />
              Print / PDF
            </Button>
          </div>
        }
      />

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        {/* Budget & Season Overview */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="border-primary/25 lg:col-span-5">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Wallet className="h-5 w-5 text-primary" />
                Estimated Budget (1 traveller)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-baseline justify-between border-b pb-3">
                <span className="text-muted-foreground">Total Estimate</span>
                <div className="text-right">
                  <span className="text-2xl font-bold text-primary">
                    ${Math.round(plan.budget_breakdown.total_usd).toLocaleString()} USD
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    ≈ LKR {plan.budget_breakdown.total_lkr.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-muted/60 p-3">
                  <span className="text-muted-foreground">
                    Stays ({plan.budget_breakdown.nights} nights)
                  </span>
                  <p className="mt-0.5 text-base font-semibold">
                    ${Math.round(plan.budget_breakdown.accommodation_usd)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <span className="text-muted-foreground">Entry Fees</span>
                  <p className="mt-0.5 text-base font-semibold">
                    ${Math.round(plan.budget_breakdown.entry_fees_usd)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <span className="text-muted-foreground">Transport</span>
                  <p className="mt-0.5 text-base font-semibold">
                    ${Math.round(plan.budget_breakdown.transport_usd)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <span className="text-muted-foreground">Meals &amp; Tuk-Tuks</span>
                  <p className="mt-0.5 text-base font-semibold">
                    ${Math.round(plan.budget_breakdown.meals_and_misc_usd)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Route Map */}
          <div className="no-print space-y-2.5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <MapPin className="h-4 w-4 text-primary" />
                Route Map
              </span>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={mapDay === "all" ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setMapDay("all")}
                >
                  All
                </Button>
                {plan.itinerary.map((d) => (
                  <Button
                    key={`m-${d.day}`}
                    type="button"
                    size="sm"
                    variant={mapDay === d.day ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    onClick={() => setMapDay(d.day)}
                  >
                    D{d.day}
                  </Button>
                ))}
              </div>
            </div>
            <ItineraryMap
              itinerary={plan.itinerary}
              selectedDay={mapDay}
              onSelectDay={setMapDay}
              heightPx={360}
            />
          </div>
        </div>

        {/* Full Day-by-Day Itinerary */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <Calendar className="h-5 w-5 text-primary" />
            Day-by-Day Schedule
          </h2>
          <div className="space-y-4">
            {plan.itinerary.map((day) => (
              <Card key={day.day} className="overflow-hidden">
                <CardHeader className="border-b bg-accent/25 py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: DAY_COLORS[(day.day - 1) % DAY_COLORS.length],
                          }}
                        />
                        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                          Day {day.day} · {day.region_name}
                        </span>
                      </div>
                      <CardTitle className="mt-0.5 text-xl">{day.title}</CardTitle>
                    </div>
                    {day.travel_note && (
                      <Badge variant="outline" className="gap-1 bg-card text-xs font-normal">
                        <TrainFront className="h-3.5 w-3.5 text-primary" />
                        {day.travel_note}
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 p-5">
                  <div className="space-y-2.5">
                    {day.activities.map((act, idx) => (
                      <div
                        key={`${day.day}-${idx}`}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-xl border bg-background/70 p-3.5 text-sm"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary" className="text-[11px]">
                              {act.time_of_day}
                            </Badge>
                            {act.place_slug ? (
                              <Link
                                href={`/destinations/${act.place_slug}`}
                                className="font-semibold text-primary hover:underline"
                              >
                                {act.place_name}
                              </Link>
                            ) : (
                              <span className="font-semibold">{act.place_name}</span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{act.summary}</p>
                        </div>
                        <div className="shrink-0 text-right text-xs text-muted-foreground">
                          <span>~{act.duration_hours}h</span>
                          {act.entry_fee_usd > 0 && (
                            <span className="block font-semibold text-foreground">
                              Entry: ${act.entry_fee_usd} USD
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {day.stay && (
                      <div className="rounded-xl border border-primary/25 bg-accent/25 p-3.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="inline-flex items-center gap-1 font-semibold text-primary">
                              <BedDouble className="h-4 w-4" />
                              Stay ({day.stay.town})
                            </p>
                            <p className="mt-1 text-sm font-semibold">{day.stay.name}</p>
                            <p className="capitalize text-muted-foreground">
                              {day.stay.stay_type} · Est. ${Math.round(day.stay.price_per_night_usd)}
                              /night
                            </p>
                          </div>
                          <a
                            href={day.stay.check_live_prices_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="no-print inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent"
                          >
                            Live rates <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 rounded-xl border bg-muted/40 p-3.5 text-xs">
                      <p className="flex items-start gap-1.5">
                        <UtensilsCrossed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>
                          <strong>Try eating:</strong> {day.food_suggestion}
                        </span>
                      </p>
                      <p>
                        <strong>Local tip:</strong> {day.culture_tip}
                      </p>
                      <p className="text-muted-foreground">
                        <strong>Rainy backup:</strong> {day.rainy_day_backup}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* CTA Banner */}
        <Card className="no-print border-primary/25 bg-accent/35 text-center">
          <CardContent className="space-y-3 p-8">
            <h3 className="font-display text-2xl font-semibold text-primary">
              Inspired by this Sri Lanka route?
            </h3>
            <p className="mx-auto max-w-lg text-sm text-muted-foreground">
              Customize your own trip length, budget tier, travel month and interests with Tour
              Sri&apos;s 4-Agent LangGraph Trip Planner.
            </p>
            <Button asChild variant="gold" size="lg" className="rounded-full">
              <Link href="/plan">
                <Sparkles className="h-4 w-4" />
                Build Your Own AI Trip
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <TripPostcardModal open={postcardOpen} onClose={() => setPostcardOpen(false)} plan={plan} />
    </div>
  );
}
