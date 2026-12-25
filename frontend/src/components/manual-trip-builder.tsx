"use client";
// Manual Trip Organizer — lets travellers design their own custom Sri Lanka itinerary
// day by day using verified PostgreSQL places & stays, with live USD/LKR budget calculation.
// Produces a standard `TripPlanResponse` so it works seamlessly with Route Map, Postcard,
// A4 Brochure PDF export, Save to My Trips, Public Share Links, and even AI Day Re-Planning!

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  CheckCircle2,
  MapPin,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAccommodations,
  getPlaceBySlug,
  getPlaces,
  type AccommodationOut,
  type BudgetTier,
  type ItineraryDay,
  type PlaceSummary,
  type TripPlanRequest,
  type TripPlanResponse,
} from "@/lib/api/client";
import { DAY_COLORS, MONTHS } from "@/lib/constants";

type DayActivity = ItineraryDay["activities"][number];
type DayStay = NonNullable<ItineraryDay["stay"]>;

const LKR_PER_USD = 300;
const DAILY_MEALS_USD: Record<BudgetTier, number> = { low: 15, medium: 35, luxury: 85 };
const START_CITIES = ["Colombo", "Negombo", "Kandy", "Galle", "Jaffna"];

type DraftDay = {
  day: number;
  title: string;
  base_town: string;
  region_name: string;
  travel_note: string;
  travel_cost_lkr: number;
  activities: DayActivity[];
  staySlug: string; // "" for none
  food_suggestion: string;
  culture_tip: string;
  rainy_day_backup: string;
};

function createEmptyDay(dayNum: number, startCity: string): DraftDay {
  return {
    day: dayNum,
    title: dayNum === 1 ? `Arrival & Exploring ${startCity}` : `Day ${dayNum} Exploration`,
    base_town: startCity,
    region_name: "Sri Lanka",
    travel_note: "",
    travel_cost_lkr: 2500,
    activities: [],
    staySlug: "",
    food_suggestion: "Sri Lankan Rice & Curry",
    culture_tip: "Carry a light shawl for temple visits and remove shoes before entering.",
    rainy_day_backup: "Relax at a local Ceylon tea lounge or heritage museum.",
  };
}

export function ManualTripBuilder({
  onComplete,
}: {
  onComplete: (plan: TripPlanResponse, prefs: TripPlanRequest) => void;
}) {
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [stays, setStays] = useState<AccommodationOut[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [title, setTitle] = useState("My Custom Sri Lanka Journey");
  const [startCity, setStartCity] = useState("Colombo");
  const [month, setMonth] = useState(3);
  const [budget, setBudget] = useState<BudgetTier>("medium");
  const [activeDayNum, setActiveDayNum] = useState(1);
  const [draftDays, setDraftDays] = useState<DraftDay[]>([
    createEmptyDay(1, "Colombo"),
    createEmptyDay(2, "Kandy"),
    createEmptyDay(3, "Ella"),
  ]);

  // Add-stop form state for current day
  const [selectedPlaceSlug, setSelectedPlaceSlug] = useState("");
  const [selectedSlot, setSelectedSlot] = useState<"Morning" | "Afternoon" | "Evening">("Morning");
  const [customStopName, setCustomStopName] = useState("");
  const [placeFilter, setPlaceFilter] = useState("");

  useEffect(() => {
    Promise.all([getPlaces({ limit: 60 }), getAccommodations()])
      .then(([pRes, sRes]) => {
        setPlaces(pRes.items);
        setStays(sRes);
        if (pRes.items[0]) setSelectedPlaceSlug(pRes.items[0].slug);
      })
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  }, []);

  const staysBySlug = useMemo(
    () => new Map(stays.map((s) => [s.slug, s])),
    [stays],
  );

  const filteredPlaces = useMemo(() => {
    const q = placeFilter.trim().toLowerCase();
    if (!q) return places;
    return places.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.region.name.toLowerCase().includes(q),
    );
  }, [places, placeFilter]);

  const currentDay = draftDays.find((d) => d.day === activeDayNum) ?? draftDays[0];

  function updateCurrentDay(patch: Partial<DraftDay>) {
    setDraftDays((prev) =>
      prev.map((d) => (d.day === currentDay.day ? { ...d, ...patch } : d)),
    );
  }

  function setDayCount(newCount: number) {
    setDraftDays((prev) => {
      if (newCount === prev.length) return prev;
      if (newCount < prev.length) {
        if (activeDayNum > newCount) setActiveDayNum(newCount);
        return prev.slice(0, newCount);
      }
      const extra: DraftDay[] = [];
      for (let i = prev.length + 1; i <= newCount; i++) {
        extra.push(createEmptyDay(i, prev[prev.length - 1]?.base_town || startCity));
      }
      return [...prev, ...extra];
    });
  }

  async function addVerifiedPlace() {
    const place = places.find((p) => p.slug === selectedPlaceSlug);
    if (!place) return;
    let verifiedFeeUsd = 0;
    try {
      const detail = await getPlaceBySlug(place.slug);
      if (detail?.entry_fee_foreign_usd != null) {
        verifiedFeeUsd = Number(detail.entry_fee_foreign_usd);
      }
    } catch {
      // Fallback to 0 if detail fetch fails
    }
    const act: DayActivity = {
      time_of_day: selectedSlot,
      place_slug: place.slug,
      place_name: place.name,
      summary: place.short_description,
      entry_fee_usd: verifiedFeeUsd,
      duration_hours: 2.5,
      latitude: place.latitude,
      longitude: place.longitude,
    };
    const nextActivities = [...currentDay.activities, act];
    updateCurrentDay({
      activities: nextActivities,
      region_name:
        currentDay.region_name === "Sri Lanka" ? place.region.name : currentDay.region_name,
      title:
        currentDay.activities.length === 0
          ? `${place.name} & ${place.region.name}`
          : currentDay.title,
    });
  }

  function addCustomStop() {
    const clean = customStopName.trim();
    if (!clean) return;
    const act: DayActivity = {
      time_of_day: selectedSlot,
      place_slug: null,
      place_name: clean,
      summary: "Custom traveller stop added manually.",
      entry_fee_usd: 0,
      duration_hours: 2,
      latitude: null,
      longitude: null,
    };
    updateCurrentDay({ activities: [...currentDay.activities, act] });
    setCustomStopName("");
  }

  function removeActivity(idx: number) {
    updateCurrentDay({
      activities: currentDay.activities.filter((_, i) => i !== idx),
    });
  }

  function moveActivity(idx: number, delta: -1 | 1) {
    const target = idx + delta;
    if (target < 0 || target >= currentDay.activities.length) return;
    const copy = [...currentDay.activities];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    updateCurrentDay({ activities: copy });
  }

  // Live Real-Time Budget Calculation
  const liveBudget = useMemo(() => {
    let stayUsd = 0;
    let nights = 0;
    let feesUsd = 0;
    let transportLkr = 0;
    for (const d of draftDays) {
      const s = d.staySlug ? staysBySlug.get(d.staySlug) : undefined;
      if (s) {
        stayUsd += Number(s.price_per_night_usd);
        nights += 1;
      }
      for (const act of d.activities) {
        feesUsd += Number(act.entry_fee_usd || 0);
      }
      transportLkr += Number(d.travel_cost_lkr || 0);
    }
    const transportUsd = Math.round((transportLkr / LKR_PER_USD) * 100) / 100;
    const mealsUsd = draftDays.length * DAILY_MEALS_USD[budget];
    const totalUsd = Math.round((stayUsd + feesUsd + transportUsd + mealsUsd) * 100) / 100;
    return {
      stayUsd,
      nights,
      feesUsd,
      transportUsd,
      mealsUsd,
      totalUsd,
      totalLkr: Math.round(totalUsd * LKR_PER_USD),
    };
  }, [draftDays, staysBySlug, budget]);

  function handleBuildPlan() {
    const builtDays: ItineraryDay[] = draftDays.map((d) => {
      const stayRec = d.staySlug ? staysBySlug.get(d.staySlug) : undefined;
      const stayObj: DayStay | null = stayRec
        ? {
            name: stayRec.name,
            town: stayRec.town,
            stay_type: stayRec.stay_type,
            budget_tier: stayRec.budget_tier,
            price_per_night_usd: Number(stayRec.price_per_night_usd),
            source: "tour_sri_db",
            latitude: stayRec.latitude,
            longitude: stayRec.longitude,
            check_live_prices_url: `https://www.google.com/travel/search?q=${encodeURIComponent(
              `${stayRec.name} ${stayRec.town} Sri Lanka hotel`,
            )}`,
          }
        : null;

      return {
        day: d.day,
        title: d.title.trim() || `Day ${d.day}`,
        base_town: d.base_town.trim() || startCity,
        region_name: d.region_name.trim() || "Sri Lanka",
        travel_note: d.travel_note.trim(),
        travel_minutes: 0,
        travel_cost_lkr: Math.max(0, Number(d.travel_cost_lkr || 0)),
        activities:
          d.activities.length > 0
            ? d.activities
            : [
                {
                  time_of_day: "Morning",
                  place_slug: null,
                  place_name: `Explore ${d.base_town || startCity}`,
                  summary: "Flexible free exploration day.",
                  entry_fee_usd: 0,
                  duration_hours: 3,
                  latitude: null,
                  longitude: null,
                },
              ],
        stay: stayObj,
        food_suggestion: d.food_suggestion,
        culture_tip: d.culture_tip,
        rainy_day_backup: d.rainy_day_backup,
      };
    });

    const monthName = MONTHS.find((m) => m.value === month)?.name ?? "";
    const prefs: TripPlanRequest = {
      days: builtDays.length,
      interests: ["custom"],
      budget,
      start_city: startCity,
      month,
    };

    const finalPlan: TripPlanResponse = {
      title: title.trim() || `My ${builtDays.length}-Day Sri Lanka Trip`,
      summary: `Custom ${builtDays.length}-day Sri Lanka itinerary organized manually starting from ${startCity} in ${monthName}, with verified DB fees and selected stays.`,
      days: builtDays.length,
      month,
      start_city: startCity,
      budget,
      season_summary: `Custom trip scheduled for ${monthName}. Check individual day weather alerts in My Trips anytime.`,
      weather_alerts: [
        "Manual itinerary created — save to My Trips to run live Proactive Weather Guardian checks across all your stops.",
      ],
      itinerary: builtDays,
      budget_breakdown: {
        budget_tier: budget,
        exchange_rate_lkr_per_usd: LKR_PER_USD,
        accommodation_usd: liveBudget.stayUsd,
        entry_fees_usd: liveBudget.feesUsd,
        transport_usd: liveBudget.transportUsd,
        meals_and_misc_usd: liveBudget.mealsUsd,
        total_usd: liveBudget.totalUsd,
        total_lkr: liveBudget.totalLkr,
        nights: liveBudget.nights,
        notes: `Calculated live from your chosen Tour Sri DB places, stays (${liveBudget.nights} nights), transport, and ~$${DAILY_MEALS_USD[budget]}/day meals.`,
      },
      agent_trace: [
        {
          agent: "Manual Trip Organizer",
          action: "Hand-crafted itinerary grounded in Tour Sri catalog",
          summary: `Built ${builtDays.length} day(s) manually with real DB coordinates, entry fees, and accommodation rates.`,
          tools_called: ["catalog:places", "catalog:accommodations", "live_budget_math"],
        },
      ],
      revisions: 0,
    };

    onComplete(finalPlan, prefs);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Left: Day-by-Day Editor */}
      <div className="space-y-5 lg:col-span-8">
        {/* Trip Metadata Card */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">1. Trip Basics</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="manual-title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Trip Title
              </label>
              <input
                id="manual-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="manual-days" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Days ({draftDays.length})
              </label>
              <select
                id="manual-days"
                value={draftDays.length}
                onChange={(e) => setDayCount(Number(e.target.value))}
                className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "Day" : "Days"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="manual-month" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Travel Month
              </label>
              <select
                id="manual-month"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="manual-city" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Starting City
              </label>
              <select
                id="manual-city"
                value={startCity}
                onChange={(e) => setStartCity(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              >
                {START_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="manual-tier" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Budget Tier (Meals Estimate)
              </label>
              <select
                id="manual-tier"
                value={budget}
                onChange={(e) => setBudget(e.target.value as BudgetTier)}
                className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="low">Budget (Low · ~$15/day meals)</option>
                <option value="medium">Mid-range (Medium · ~$35/day meals)</option>
                <option value="luxury">Luxury (~$85/day dining)</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Day Selector Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-card p-2.5">
          {draftDays.map((d) => {
            const active = d.day === currentDay.day;
            const dot = DAY_COLORS[(d.day - 1) % DAY_COLORS.length];
            return (
              <button
                key={d.day}
                type="button"
                onClick={() => setActiveDayNum(d.day)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent bg-muted/60 text-foreground hover:bg-muted"
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} />
                Day {d.day}
                <span className="opacity-75">({d.activities.length})</span>
              </button>
            );
          })}
        </div>

        {/* Active Day Editor */}
        <Card>
          <CardHeader className="border-b bg-accent/25 py-4">
            <CardTitle className="text-lg">
              2. Organize Day {currentDay.day} Stops &amp; Stay
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">Day Headline</label>
                <input
                  type="text"
                  value={currentDay.title}
                  onChange={(e) => updateCurrentDay({ title: e.target.value })}
                  className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Base Town</label>
                <input
                  type="text"
                  value={currentDay.base_town}
                  onChange={(e) => updateCurrentDay({ base_town: e.target.value })}
                  placeholder="e.g. Kandy, Ella"
                  className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Add Verified Place Picker */}
            <div className="space-y-2.5 rounded-xl border bg-muted/35 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <MapPin className="h-3.5 w-3.5" />
                Add Verified Sri Lanka Destination (Auto-fills GPS &amp; Entry Fee)
              </p>

              <div className="grid gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={placeFilter}
                  onChange={(e) => setPlaceFilter(e.target.value)}
                  placeholder="Filter places (e.g. Sigiriya, Ella, Beach)…"
                  className="min-h-9 rounded-lg border border-input bg-background px-3 py-1.5 text-xs sm:col-span-4"
                />
                <select
                  value={selectedPlaceSlug}
                  onChange={(e) => setSelectedPlaceSlug(e.target.value)}
                  disabled={loadingCatalog}
                  className="min-h-9 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs sm:col-span-5"
                >
                  {filteredPlaces.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name} ({p.region.name})
                    </option>
                  ))}
                </select>
                <select
                  value={selectedSlot}
                  onChange={(e) =>
                    setSelectedSlot(e.target.value as "Morning" | "Afternoon" | "Evening")
                  }
                  className="min-h-9 rounded-lg border border-input bg-background px-2 py-1.5 text-xs sm:col-span-3"
                >
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening">Evening</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button type="button" size="sm" onClick={addVerifiedPlace} disabled={!selectedPlaceSlug}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Selected Place
                </Button>

                <div className="flex flex-1 items-center gap-1.5">
                  <input
                    type="text"
                    value={customStopName}
                    onChange={(e) => setCustomStopName(e.target.value)}
                    placeholder="Or add custom stop (e.g. Scenic Train to Ella)…"
                    className="min-h-8 min-w-[180px] flex-1 rounded-lg border border-input bg-background px-2.5 py-1 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!customStopName.trim()}
                    onClick={addCustomStop}
                  >
                    + Custom
                  </Button>
                </div>
              </div>
            </div>

            {/* Current Day Activity List */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Day {currentDay.day} Stops ({currentDay.activities.length})
              </p>
              {currentDay.activities.length === 0 ? (
                <p className="rounded-xl border border-dashed p-5 text-center text-xs text-muted-foreground">
                  No stops added to Day {currentDay.day} yet. Pick a verified Sri Lanka place above!
                </p>
              ) : (
                currentDay.activities.map((act, idx) => (
                  <div
                    key={`${currentDay.day}-${idx}-${act.place_name}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-background/80 p-3 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-[10px]">
                        {act.time_of_day}
                      </Badge>
                      <span className="font-semibold text-foreground">{act.place_name}</span>
                      {act.entry_fee_usd > 0 && (
                        <Badge variant="gold" className="text-[10px]">
                          ${act.entry_fee_usd} USD
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0}
                        onClick={() => moveActivity(idx, -1)}
                        className="h-7 w-7 p-0"
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={idx === currentDay.activities.length - 1}
                        onClick={() => moveActivity(idx, 1)}
                        className="h-7 w-7 p-0"
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => removeActivity(idx)}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-red-600"
                        aria-label="Remove stop"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Stay & Transport Picker */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <BedDouble className="h-3.5 w-3.5 text-primary" />
                  Tonight&apos;s Stay (Verified DB Stays)
                </label>
                <select
                  value={currentDay.staySlug}
                  onChange={(e) => updateCurrentDay({ staySlug: e.target.value })}
                  className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                >
                  <option value="">No overnight stay (or departure day)</option>
                  {stays.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.town} — {s.name} ({s.budget_tier} · ${Math.round(s.price_per_night_usd)}
                      /night)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Estimated Day Transport (LKR)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={currentDay.travel_cost_lkr}
                  onChange={(e) =>
                    updateCurrentDay({ travel_cost_lkr: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right: Live Budget Summary & Launch Dashboard */}
      <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-4">
        <Card className="border-primary/30 shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Wallet className="h-5 w-5 text-primary" />
              Live Custom Budget
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="border-b pb-3">
              <span className="text-xs text-muted-foreground">Estimated Total (1 traveller)</span>
              <p className="text-3xl font-bold text-primary">
                ${Math.round(liveBudget.totalUsd).toLocaleString()} USD
              </p>
              <p className="text-xs text-muted-foreground">
                ≈ LKR {liveBudget.totalLkr.toLocaleString()}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Stays ({liveBudget.nights} nights)</span>
                <span className="font-semibold">${Math.round(liveBudget.stayUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Verified Entry Fees</span>
                <span className="font-semibold">${Math.round(liveBudget.feesUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Transport</span>
                <span className="font-semibold">${Math.round(liveBudget.transportUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Meals &amp; Tuk-Tuks</span>
                <span className="font-semibold">${Math.round(liveBudget.mealsUsd)}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="gold"
              size="lg"
              className="w-full rounded-xl"
              onClick={handleBuildPlan}
            >
              <CheckCircle2 className="h-4 w-4" />
              Open in Trip Dashboard
            </Button>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Once opened, you can view your custom route on the interactive map, save it to My
              Trips, share a public link, download a Postcard PNG, export a Brochure PDF, or even AI
              Re-Plan any single day!
            </p>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
