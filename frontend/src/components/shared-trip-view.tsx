"use client";
// Interactive Client view for public shareable itineraries (`/trips/[share_token]`).
// Uses a clean 4-Tab Travel Dashboard (Day-by-Day with Day pills & Prev/Next, Route Map,
// Budget & Stays, Weather & Tips) so friends never have to endlessly scroll,
// plus Vintage Postcard Studio and Editorial A4 Brochure PDF export.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  BedDouble,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  MapPin,
  Share2,
  Sparkles,
  TrainFront,
  Umbrella,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

import { PageHero } from "@/components/page-hero";
import { useToast } from "@/components/toast-provider";
import { TripPostcardModal } from "@/components/trip-postcard-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ItineraryDay, SharedItineraryOut } from "@/lib/api/client";
import { DAY_COLORS, MONTHS } from "@/lib/constants";
import { exportItineraryBrochurePdf } from "@/lib/export-itinerary-pdf";
import { safeExternalUrl } from "@/lib/utils";

const ItineraryMap = dynamic(() => import("@/components/itinerary-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] items-center justify-center rounded-2xl border bg-muted text-sm text-muted-foreground">
      Loading shared route map…
    </div>
  ),
});

type SharedTab = "schedule" | "map" | "budget" | "weather";

const SHARED_TABS: { id: SharedTab; label: string }[] = [
  { id: "schedule", label: "Day-by-Day" },
  { id: "map", label: "Route Map" },
  { id: "budget", label: "Budget & Stays" },
  { id: "weather", label: "Weather & Tips" },
];

function SharedDayCard({
  day,
  onOpenOnMap,
}: {
  day: ItineraryDay;
  onOpenOnMap: (dayNumber: number) => void;
}) {
  const accentColor = DAY_COLORS[(day.day - 1) % DAY_COLORS.length];

  return (
    <Card className="overflow-hidden border-border/80 shadow-sm">
      <CardHeader className="border-b bg-accent/25 py-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: accentColor }}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                Day {day.day} · {day.region_name}
              </span>
            </div>
            <CardTitle className="text-xl leading-snug">{day.title}</CardTitle>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {day.travel_note && (
              <span className="inline-flex items-start gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs text-muted-foreground">
                <TrainFront className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>{day.travel_note}</span>
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2.5 text-xs text-primary"
              onClick={() => onOpenOnMap(day.day)}
            >
              <MapPin className="h-3.5 w-3.5" />
              View on map
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 p-5">
        <div className="space-y-2.5">
          {day.activities.map((act, idx) => (
            <div
              key={`${day.day}-${idx}`}
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-background/70 p-3.5 text-sm transition-colors hover:border-primary/35"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="text-[11px]">
                    {act.time_of_day}
                  </Badge>
                  {act.place_slug ? (
                    <Link
                      href={`/destinations/${act.place_slug}`}
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {act.place_name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{act.place_name}</span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{act.summary}</p>
              </div>
              <div className="shrink-0 text-right text-xs text-muted-foreground">
                <span className="font-medium">~{act.duration_hours}h</span>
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
          {day.stay ? (
            <div className="rounded-xl border border-primary/25 bg-accent/25 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1 font-semibold text-primary">
                    <BedDouble className="h-4 w-4 shrink-0" />
                    Tonight&apos;s Stay ({day.stay.town})
                  </p>
                  <p className="mt-1 text-sm font-semibold text-foreground">{day.stay.name}</p>
                  <p className="capitalize text-muted-foreground">
                    {day.stay.stay_type} · Est. ${Math.round(day.stay.price_per_night_usd)}/night
                  </p>
                </div>
                {safeExternalUrl(day.stay.check_live_prices_url) && (
                  <a
                    href={safeExternalUrl(day.stay.check_live_prices_url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-card px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent"
                  >
                    Live rates
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center rounded-xl border border-dashed bg-muted/20 p-3.5 text-xs text-muted-foreground">
              Final departure day — no overnight stay budgeted.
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
  );
}

export function SharedTripView({ shared }: { shared: SharedItineraryOut }) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [postcardOpen, setPostcardOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SharedTab>("schedule");
  const [selectedDay, setSelectedDay] = useState<number | "all">(
    shared.plan.itinerary[0]?.day ?? 1,
  );
  const [mapDay, setMapDay] = useState<number | "all">("all");
  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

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

  function handleExportBrochure() {
    const opened = exportItineraryBrochurePdf(plan, { sharedBy: shared.owner_name });
    if (!opened) {
      toastError(
        "Popup blocked",
        "Allow popups for this site to open the A4 Travel Brochure PDF exporter.",
      );
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    e.preventDefault();
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % SHARED_TABS.length;
    if (e.key === "ArrowLeft") nextIdx = (idx - 1 + SHARED_TABS.length) % SHARED_TABS.length;
    if (e.key === "Home") nextIdx = 0;
    if (e.key === "End") nextIdx = SHARED_TABS.length - 1;
    setActiveTab(SHARED_TABS[nextIdx].id);
    tabButtonRefs.current[nextIdx]?.focus();
  }

  function openDayOnMap(dayNum: number) {
    setMapDay(dayNum);
    setActiveTab("map");
  }

  const activeDayObj =
    selectedDay !== "all"
      ? plan.itinerary.find((d) => d.day === selectedDay) ?? plan.itinerary[0]
      : null;
  const activeDayIndex = activeDayObj
    ? plan.itinerary.findIndex((d) => d.day === activeDayObj.day)
    : -1;
  const prevDayObj = activeDayIndex > 0 ? plan.itinerary[activeDayIndex - 1] : null;
  const nextDayObj =
    activeDayIndex >= 0 && activeDayIndex < plan.itinerary.length - 1
      ? plan.itinerary[activeDayIndex + 1]
      : null;

  const totalStops = plan.itinerary.reduce((acc, d) => acc + d.activities.length, 0);
  const staysList = plan.itinerary.filter((d) => d.stay != null);
  const totalUsd = Math.max(plan.budget_breakdown.total_usd, 1);
  const stayPct = Math.round((plan.budget_breakdown.accommodation_usd / totalUsd) * 100);
  const feePct = Math.round((plan.budget_breakdown.entry_fees_usd / totalUsd) * 100);
  const transportPct = Math.round((plan.budget_breakdown.transport_usd / totalUsd) * 100);
  const mealsPct = Math.max(0, 100 - stayPct - feePct - transportPct);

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
              onClick={handleExportBrochure}
              className="rounded-full border-white/35 bg-white/10 text-white backdrop-blur-md hover:bg-white hover:text-[#12261c]"
            >
              <FileText className="h-4 w-4" />
              Brochure PDF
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
          </div>
        }
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* 4 Clickable Summary KPI Tiles */}
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="grid grid-cols-2 divide-x divide-y text-xs sm:grid-cols-4 sm:divide-y-0">
            <button
              type="button"
              onClick={() => setActiveTab("budget")}
              className="flex items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/30"
            >
              <div>
                <span className="text-muted-foreground">Est. Total (1 pax)</span>
                <p className="mt-0.5 text-base font-bold text-primary">
                  ${Math.round(plan.budget_breakdown.total_usd).toLocaleString()} USD
                </p>
              </div>
              <Wallet className="h-4 w-4 shrink-0 text-primary/70" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("budget")}
              className="flex items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/30"
            >
              <div>
                <span className="text-muted-foreground">Accommodations</span>
                <p className="mt-0.5 text-base font-bold text-foreground">
                  {plan.budget_breakdown.nights} nights · $
                  {Math.round(plan.budget_breakdown.accommodation_usd)}
                </p>
              </div>
              <BedDouble className="h-4 w-4 shrink-0 text-primary/70" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("map")}
              className="flex items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/30"
            >
              <div>
                <span className="text-muted-foreground">Route Stops</span>
                <p className="mt-0.5 text-base font-bold text-foreground">
                  {totalStops} stops · {plan.days} days
                </p>
              </div>
              <MapPin className="h-4 w-4 shrink-0 text-primary/70" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("weather")}
              className="flex items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/30"
            >
              <div>
                <span className="text-muted-foreground">Season &amp; Tips</span>
                <p className="mt-0.5 text-base font-bold text-foreground">
                  {monthName} · {plan.weather_alerts.length} note(s)
                </p>
              </div>
              <CloudRain className="h-4 w-4 shrink-0 text-primary/70" />
            </button>
          </div>
        </div>

        {/* Accessible 4-Tab Workspace Navigation */}
        <div
          role="tablist"
          aria-label="Shared itinerary sections"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-muted/40 p-1.5"
        >
          {SHARED_TABS.map((tab, idx) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabButtonRefs.current[idx] = el;
                }}
                role="tab"
                id={`shared-tab-${tab.id}`}
                aria-selected={isSelected}
                aria-controls={`shared-panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  isSelected
                    ? "bg-card text-primary shadow-xs ring-1 ring-border"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                }`}
              >
                {tab.id === "schedule" && <Calendar className="h-4 w-4 shrink-0" />}
                {tab.id === "map" && <MapPin className="h-4 w-4 shrink-0" />}
                {tab.id === "budget" && <Wallet className="h-4 w-4 shrink-0" />}
                {tab.id === "weather" && <CloudRain className="h-4 w-4 shrink-0" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: DAY-BY-DAY SCHEDULE (ZERO SCROLL FATIGUE) */}
        {activeTab === "schedule" && (
          <section
            role="tabpanel"
            id="shared-panel-schedule"
            aria-labelledby="shared-tab-schedule"
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-xs">
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Select itinerary day">
                {plan.itinerary.map((day) => {
                  const isSelected = selectedDay === day.day;
                  const dotColor = DAY_COLORS[(day.day - 1) % DAY_COLORS.length];
                  return (
                    <button
                      key={day.day}
                      type="button"
                      onClick={() => setSelectedDay(day.day)}
                      aria-pressed={isSelected}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-transparent bg-muted/50 text-foreground hover:border-border hover:bg-muted"
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white/80"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold">Day {day.day}</span>
                      <span
                        className={`hidden sm:inline ${
                          isSelected ? "text-primary-foreground/85" : "text-muted-foreground"
                        }`}
                      >
                        · {day.region_name}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setSelectedDay("all")}
                  aria-pressed={selectedDay === "all"}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                    selectedDay === "all"
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-transparent bg-muted/50 text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  All Days
                </button>
              </div>

              {selectedDay !== "all" && activeDayObj && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!prevDayObj}
                    onClick={() => prevDayObj && setSelectedDay(prevDayObj.day)}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <span className="px-1 text-xs font-medium text-muted-foreground tabular-nums">
                    {activeDayObj.day}/{plan.itinerary.length}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!nextDayObj}
                    onClick={() => nextDayObj && setSelectedDay(nextDayObj.day)}
                    className="h-8 px-2.5 text-xs"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {selectedDay === "all" ? (
              <div className="space-y-4">
                {plan.itinerary.map((day) => (
                  <SharedDayCard key={day.day} day={day} onOpenOnMap={openDayOnMap} />
                ))}
              </div>
            ) : (
              activeDayObj && <SharedDayCard day={activeDayObj} onOpenOnMap={openDayOnMap} />
            )}
          </section>
        )}

        {/* TAB 2: ROUTE MAP */}
        {activeTab === "map" && (
          <section
            role="tabpanel"
            id="shared-panel-map"
            aria-labelledby="shared-tab-map"
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={mapDay === "all" ? "default" : "outline"}
                  className="h-8 px-3 text-xs"
                  onClick={() => setMapDay("all")}
                >
                  All {plan.days} Days
                </Button>
                {plan.itinerary.map((d) => (
                  <Button
                    key={`map-d-${d.day}`}
                    type="button"
                    size="sm"
                    variant={mapDay === d.day ? "default" : "outline"}
                    className="h-8 gap-1.5 px-2.5 text-xs"
                    onClick={() => setMapDay(d.day)}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: DAY_COLORS[(d.day - 1) % DAY_COLORS.length] }}
                    />
                    Day {d.day}
                  </Button>
                ))}
              </div>
              <span className="text-xs text-muted-foreground">
                Click markers for stop details &amp; accommodation pins
              </span>
            </div>

            <ItineraryMap
              itinerary={plan.itinerary}
              selectedDay={mapDay}
              onSelectDay={setMapDay}
              heightPx={480}
            />
          </section>
        )}

        {/* TAB 3: BUDGET & STAYS */}
        {activeTab === "budget" && (
          <section
            role="tabpanel"
            id="shared-panel-budget"
            aria-labelledby="shared-tab-budget"
            className="space-y-6"
          >
            <Card className="border-primary/25">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Wallet className="h-5 w-5 text-primary" />
                    Estimated Budget Breakdown (1 traveller)
                  </CardTitle>
                  <div className="text-right">
                    <span className="text-2xl font-bold text-primary">
                      ${Math.round(plan.budget_breakdown.total_usd).toLocaleString()} USD
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      (≈ LKR {plan.budget_breakdown.total_lkr.toLocaleString()})
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {/* Stacked Cost Bar */}
                <div className="space-y-2">
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      style={{ width: `${stayPct}%` }}
                      className="bg-emerald-700"
                      title={`Stays: ${stayPct}%`}
                    />
                    <div
                      style={{ width: `${feePct}%` }}
                      className="bg-amber-500"
                      title={`Entry Fees: ${feePct}%`}
                    />
                    <div
                      style={{ width: `${transportPct}%` }}
                      className="bg-sky-600"
                      title={`Transport: ${transportPct}%`}
                    />
                    <div
                      style={{ width: `${mealsPct}%` }}
                      className="bg-violet-500"
                      title={`Meals & Tuk-Tuks: ${mealsPct}%`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" />
                      Stays ({stayPct}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      Entry Fees ({feePct}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
                      Transport ({transportPct}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
                      Meals &amp; Local ({mealsPct}%)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-muted/60 p-3.5">
                    <span className="text-xs text-muted-foreground">
                      Stays ({plan.budget_breakdown.nights} nights)
                    </span>
                    <p className="mt-1 text-lg font-bold">
                      ${Math.round(plan.budget_breakdown.accommodation_usd)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3.5">
                    <span className="text-xs text-muted-foreground">Entry Fees (DB)</span>
                    <p className="mt-1 text-lg font-bold">
                      ${Math.round(plan.budget_breakdown.entry_fees_usd)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3.5">
                    <span className="text-xs text-muted-foreground">Intercity Transport</span>
                    <p className="mt-1 text-lg font-bold">
                      ${Math.round(plan.budget_breakdown.transport_usd)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3.5">
                    <span className="text-xs text-muted-foreground">Meals &amp; Tuk-Tuks</span>
                    <p className="mt-1 text-lg font-bold">
                      ${Math.round(plan.budget_breakdown.meals_and_misc_usd)}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{plan.budget_breakdown.notes}</p>
              </CardContent>
            </Card>

            {/* Night-by-Night Stays */}
            {staysList.length > 0 && (
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 font-display text-xl font-semibold">
                  <BedDouble className="h-5 w-5 text-primary" />
                  Night-by-Night Accommodations ({staysList.length} nights)
                </h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {staysList.map((d) => (
                    <Card key={`stay-${d.day}`} className="border-primary/20">
                      <CardContent className="space-y-2 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <Badge variant="secondary">Night {d.day}</Badge>
                          <span className="font-semibold text-primary">
                            ~${Math.round(d.stay!.price_per_night_usd)}/night
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-foreground">{d.stay!.name}</p>
                        <p className="capitalize text-muted-foreground">
                          {d.stay!.town} · {d.stay!.stay_type}
                        </p>
                        {safeExternalUrl(d.stay!.check_live_prices_url) && (
                          <a
                            href={safeExternalUrl(d.stay!.check_live_prices_url)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 pt-1 font-medium text-primary hover:underline"
                          >
                            Check live rates
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: WEATHER & LOCAL TIPS */}
        {activeTab === "weather" && (
          <section
            role="tabpanel"
            id="shared-panel-weather"
            aria-labelledby="shared-tab-weather"
            className="space-y-5"
          >
            <Card className="border-primary/25 bg-accent/20">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <CloudRain className="h-5 w-5 text-primary" />
                  Season &amp; Weather Advisory ({monthName})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="leading-relaxed">{plan.season_summary}</p>
                {plan.weather_alerts.length > 0 && (
                  <ul className="space-y-2 border-t pt-3 text-xs">
                    {plan.weather_alerts.map((alert, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5"
                      >
                        <Umbrella className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{alert}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              {plan.itinerary.map((d) => (
                <Card key={`tips-${d.day}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base text-primary">
                      Day {d.day} · {d.region_name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p>
                      <strong>Must try:</strong> {d.food_suggestion}
                    </p>
                    <p>
                      <strong>Cultural etiquette:</strong> {d.culture_tip}
                    </p>
                    <p className="text-muted-foreground">
                      <strong>Rainy backup:</strong> {d.rainy_day_backup}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* CTA Banner */}
        <Card className="no-print border-primary/25 bg-accent/35 text-center">
          <CardContent className="space-y-3 p-8">
            <h3 className="font-display text-2xl font-semibold text-primary">
              Inspired by this Sri Lanka route?
            </h3>
            <p className="mx-auto max-w-lg text-sm text-muted-foreground">
              Customize your own trip length, budget tier, travel month and interests — with Tour
              Sri&apos;s 4-Agent AI Planner or Manual Trip Builder.
            </p>
            <Button asChild variant="gold" size="lg" className="rounded-full">
              <Link href="/plan">
                <Sparkles className="h-4 w-4" />
                Build Your Own Trip
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <TripPostcardModal open={postcardOpen} onClose={() => setPostcardOpen(false)} plan={plan} />
    </div>
  );
}
