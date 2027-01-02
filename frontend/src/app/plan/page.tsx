"use client";
// /plan — Multi-Agent LangGraph Trip Planner (Clean Tabbed Travel Dashboard):
// Auto-collapsible preferences bar + 5 Full-Width Workspace Tabs (Schedule with Day Tabs,
// Dedicated Calm Route Map with Day Highlighting, Budget & Stays, Weather & Tips, AI Agent Trace).
// Route Scout -> Weather & Season Guard -> Itinerary Architect -> Budget & Feasibility Critic.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  BedDouble,
  BookmarkCheck,
  BookmarkPlus,
  Bot,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  Compass,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  PenSquare,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  Umbrella,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { ManualTripBuilder } from "@/components/manual-trip-builder";
import { PageHero } from "@/components/page-hero";
import { useToast } from "@/components/toast-provider";
import { TripPostcardModal } from "@/components/trip-postcard-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ApiError,
  generateTripPlan,
  replanTripDay,
  saveItinerary,
  type BudgetTier,
  type ItineraryDay,
  type TripPlanRequest,
  type TripPlanResponse,
} from "@/lib/api/client";
import { DAY_COLORS, MONTHS } from "@/lib/constants";
import { exportItineraryBrochurePdf } from "@/lib/export-itinerary-pdf";
import { safeExternalUrl } from "@/lib/utils";

const ItineraryMap = dynamic(() => import("@/components/itinerary-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
      Loading interactive route map…
    </div>
  ),
});

const INTEREST_OPTIONS = [
  { slug: "nature", label: "Nature & Tea Country" },
  { slug: "culture-heritage", label: "Culture & Heritage" },
  { slug: "beach", label: "Beaches & Surf" },
  { slug: "wildlife", label: "Wildlife & Safaris" },
  { slug: "hiking", label: "Hiking & Viewpoints" },
  { slug: "city", label: "Cities & Food" },
];

const START_CITIES = ["Colombo", "Negombo", "Kandy", "Galle", "Jaffna"];

const BUDGET_OPTIONS: { value: BudgetTier; label: string; hint: string }[] = [
  { value: "low", label: "Budget (Low)", hint: "Hostels, trains & local buses (~$20–30/night)" },
  { value: "medium", label: "Mid-range (Medium)", hint: "Boutiques, scenic trains & cars (~$70–110/night)" },
  { value: "luxury", label: "Luxury", hint: "Eco-resorts & private driver (~$175–310/night)" },
];

type WorkspaceTab = "schedule" | "map" | "budget" | "weather" | "trace";

const WORKSPACE_TABS: { id: WorkspaceTab; label: string }[] = [
  { id: "schedule", label: "Day-by-Day" },
  { id: "map", label: "Route Map" },
  { id: "budget", label: "Budget & Stays" },
  { id: "weather", label: "Weather & Tips" },
  { id: "trace", label: "AI Agent Trace" },
];

const REPLAN_PRESETS = [
  "Heavy rain expected — switch to indoor temples, museums & tea factories",
  "More relaxed, slower pace with less driving",
  "Lower budget options with free viewpoints & street food",
  "Add more local Sri Lankan food & cultural immersion",
];

function DayScheduleCard({
  day,
  onOpenOnMap,
  onReplanDay,
  replanningDay,
}: {
  day: ItineraryDay;
  onOpenOnMap?: (dayNumber: number) => void;
  onReplanDay?: (dayNumber: number, reason: string) => Promise<void>;
  replanningDay?: number | null;
}) {
  const accentColor = DAY_COLORS[(day.day - 1) % DAY_COLORS.length];
  const [replanOpen, setReplanOpen] = useState(false);
  const [customReason, setCustomReason] = useState(REPLAN_PRESETS[0]);
  const isBusy = replanningDay === day.day;

  async function submitReplan(reason: string) {
    if (!onReplanDay || !reason.trim()) return;
    await onReplanDay(day.day, reason.trim());
    setReplanOpen(false);
  }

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
            <CardTitle className="text-lg leading-snug">{day.title}</CardTitle>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {day.travel_note && (
              <span className="inline-flex items-start gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs text-muted-foreground">
                <TrainFront className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>{day.travel_note}</span>
              </span>
            )}
            {onReplanDay && (
              <Button
                type="button"
                size="sm"
                variant={replanOpen ? "default" : "outline"}
                disabled={replanningDay != null}
                className="h-7 gap-1 px-2.5 text-xs"
                onClick={() => setReplanOpen((v) => !v)}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`} />
                {isBusy ? "Re-planning…" : "Re-plan Day"}
              </Button>
            )}
            {onOpenOnMap && (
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
            )}
          </div>
        </div>

        {/* Inline Event-Driven AI Re-Planner Drawer */}
        {replanOpen && onReplanDay && (
          <div className="no-print mt-3 space-y-3 rounded-xl border border-amber-500/35 bg-card p-3.5 text-xs">
            <p className="font-semibold text-primary">
              Event-Driven AI Re-Planner — adapt Day {day.day} &amp; recalculate budget
            </p>
            <div className="flex flex-wrap gap-1.5">
              {REPLAN_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={replanningDay != null}
                  onClick={() => setCustomReason(preset)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    customReason === preset
                      ? "border-primary bg-accent font-semibold text-primary"
                      : "bg-muted/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Describe how you want Day updated…"
                className="min-h-9 min-w-[220px] flex-1 rounded-lg border border-input bg-background px-3 py-1.5 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="gold"
                disabled={replanningDay != null || !customReason.trim()}
                onClick={() => submitReplan(customReason)}
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Re-planning…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Apply AI Re-Plan
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4 p-5">
        {/* Activities timeline */}
        <div className="space-y-3">
          {day.activities.map((act, idx) => (
            <div
              key={`${day.day}-${idx}`}
              className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-background/70 p-3.5 text-sm transition-colors hover:border-primary/35"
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

        {/* Tonight's Stay + Food / Local Tip / Rainy Backup */}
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

export default function PlanTripPage() {
  const { user } = useAuth();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();
  const router = useRouter();

  const [days, setDays] = useState(5);
  const [interests, setInterests] = useState<string[]>(["nature", "culture-heritage"]);
  const [budget, setBudget] = useState<BudgetTier>("medium");
  const [startCity, setStartCity] = useState("Colombo");
  const [month, setMonth] = useState(3);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedShareToken, setSavedShareToken] = useState<string | null>(null);
  const [replanningDay, setReplanningDay] = useState<number | null>(null);
  const [postcardOpen, setPostcardOpen] = useState(false);
  const [plan, setPlan] = useState<TripPlanResponse | null>(null);
  const [lastRequest, setLastRequest] = useState<TripPlanRequest | null>(null);

  // Dashboard UX state
  const [plannerMode, setPlannerMode] = useState<"ai" | "manual">("ai");
  const [formExpanded, setFormExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("schedule");
  const [selectedDay, setSelectedDay] = useState<number | "all">(1);
  const [mapDayFilter, setMapDayFilter] = useState<number | "all">("all");
  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function toggleInterest(slug: string) {
    setInterests((prev) =>
      prev.includes(slug)
        ? prev.length > 1
          ? prev.filter((item) => item !== slug)
          : prev
        : [...prev, slug],
    );
  }

  async function runPlanner(req: TripPlanRequest) {
    setLoading(true);
    setSaved(false);
    setSavedShareToken(null);
    setLastRequest(req);
    setFormExpanded(false);
    try {
      const result = await generateTripPlan(req);
      setPlan(result);
      setActiveTab("schedule");
      setSelectedDay(result.itinerary[0]?.day ?? 1);
      setMapDayFilter("all");
      toastSuccess(
        "Itinerary ready!",
        `${result.days}-day plan audited by 4 LangGraph agents ($${Math.round(result.budget_breakdown.total_usd)} USD).`,
      );
    } catch (err) {
      setFormExpanded(true);
      const msg = err instanceof ApiError ? err.message : "Could not generate itinerary.";
      toastError("Trip Planner error", msg);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runPlanner({
      days,
      interests,
      budget,
      start_city: startCity,
      month,
    });
  }

  async function handleSave() {
    if (!plan || !lastRequest) return;
    if (!user) {
      toastInfo("Sign in required", "Log in to save itineraries to My Trips.");
      router.push("/login?next=/plan");
      return;
    }
    setSaving(true);
    try {
      const created = await saveItinerary({
        title: plan.title,
        preferences: lastRequest,
        plan,
      });
      setSaved(true);
      setSavedShareToken(created.share_token);
      toastSuccess(
        "Saved to My Trips!",
        "You can now copy a public Share Link or check live weather in My Trips.",
      );
    } catch (err) {
      toastError("Save failed", err instanceof ApiError ? err.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReplanDay(dayNumber: number, reason: string) {
    if (!plan) return;
    setReplanningDay(dayNumber);
    try {
      const updated = await replanTripDay({ plan, day_number: dayNumber, reason });
      setPlan(updated);
      setSaved(false);
      toastSuccess(
        `Day ${dayNumber} re-planned!`,
        `Budget recalculated: $${Math.round(updated.budget_breakdown.total_usd).toLocaleString()} USD.`,
      );
    } catch (err) {
      toastError("Re-plan failed", err instanceof ApiError ? err.message : "Please try again.");
    } finally {
      setReplanningDay(null);
    }
  }

  async function copyShareUrl() {
    if (!savedShareToken) return;
    const url = `${window.location.origin}/trips/${savedShareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      toastSuccess("Public Share Link copied!", url);
    } catch {
      toastInfo("Share Link ready", url);
    }
  }

  function handleExportBrochure() {
    if (!plan) return;
    const opened = exportItineraryBrochurePdf(plan);
    if (!opened) {
      toastError(
        "Popup blocked",
        "Allow popups in your browser to open the A4 Travel Brochure PDF view.",
      );
    }
  }

  function handleManualComplete(customPlan: TripPlanResponse, customPrefs: TripPlanRequest) {
    setPlan(customPlan);
    setLastRequest(customPrefs);
    setDays(customPlan.days);
    setBudget(customPlan.budget);
    setStartCity(customPlan.start_city);
    setMonth(customPlan.month);
    setSaved(false);
    setSavedShareToken(null);
    setPlannerMode("ai");
    setFormExpanded(false);
    setActiveTab("schedule");
    setSelectedDay(customPlan.itinerary[0]?.day ?? 1);
    setMapDayFilter("all");
    toastSuccess(
      "Custom itinerary built!",
      `${customPlan.days}-day plan ready — preview map, export Brochure PDF, or Save to My Trips.`,
    );
  }

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    e.preventDefault();
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % WORKSPACE_TABS.length;
    if (e.key === "ArrowLeft") nextIdx = (idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
    if (e.key === "Home") nextIdx = 0;
    if (e.key === "End") nextIdx = WORKSPACE_TABS.length - 1;
    setActiveTab(WORKSPACE_TABS[nextIdx].id);
    tabButtonRefs.current[nextIdx]?.focus();
  }

  function openDayOnMap(dayNum: number) {
    setMapDayFilter(dayNum);
    setActiveTab("map");
  }

  const activeDayObj =
    plan && selectedDay !== "all"
      ? plan.itinerary.find((d) => d.day === selectedDay) ?? plan.itinerary[0]
      : null;

  const activeDayIndex =
    plan && activeDayObj ? plan.itinerary.findIndex((d) => d.day === activeDayObj.day) : -1;

  const prevDayObj =
    plan && activeDayIndex > 0 ? plan.itinerary[activeDayIndex - 1] : null;
  const nextDayObj =
    plan && activeDayIndex >= 0 && activeDayIndex < plan.itinerary.length - 1
      ? plan.itinerary[activeDayIndex + 1]
      : null;

  const mapSelectedDayObj =
    plan && mapDayFilter !== "all"
      ? plan.itinerary.find((d) => d.day === mapDayFilter) ?? null
      : null;

  const selectedMonthName = MONTHS.find((m) => m.value === month)?.name ?? "";

  // Budget percentages for stacked cost bar
  const totalUsd = plan ? Math.max(plan.budget_breakdown.total_usd, 1) : 1;
  const stayPct = plan ? Math.round((plan.budget_breakdown.accommodation_usd / totalUsd) * 100) : 0;
  const feePct = plan ? Math.round((plan.budget_breakdown.entry_fees_usd / totalUsd) * 100) : 0;
  const transportPct = plan ? Math.round((plan.budget_breakdown.transport_usd / totalUsd) * 100) : 0;
  const mealsPct = Math.max(0, 100 - stayPct - feePct - transportPct);

  const staysList = plan ? plan.itinerary.filter((d) => d.stay != null) : [];

  return (
    <div>
      <PageHero
        eyebrow="4-Agent LangGraph Workflow"
        sinhalaTag="AI චාරිකා සැලසුම්කරු"
        title="AI Sri Lanka Trip Planner"
        subtitle="Route Scout, Weather Guard, Itinerary Architect, and Budget Critic collaborate to craft your monsoon-aware route, live weather backups, stays and verified USD/LKR budget."
        backgroundImage="/scenes/nine-arch-bridge.jpg"
        stats={["4 Collaborating Agents", "Live Open-Meteo Weather", "DB-Verified Fees & Stays"]}
        actions={
          <Button
            type="button"
            variant="gold"
            disabled={loading}
            className="rounded-full"
            onClick={() => {
              setDays(7);
              setInterests(["nature"]);
              setBudget("medium");
              setStartCity("Colombo");
              setMonth(3);
              runPlanner({
                days: 7,
                interests: ["nature"],
                budget: "medium",
                start_city: "Colombo",
                month: 3,
              });
            }}
          >
            <Compass className="h-4 w-4" />
            Try 7-Day Nature (March)
          </Button>
        }
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Planner Mode Switcher: AI Multi-Agent vs Manual Trip Organizer */}
        <div className="no-print grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setPlannerMode("ai")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              plannerMode === "ai"
                ? "border-primary bg-accent/40 shadow-xs ring-1 ring-primary"
                : "bg-card hover:border-primary/40"
            }`}
          >
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                plannerMode === "ai"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">AI Multi-Agent Planner</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                4 LangGraph agents research routes, check live weather, pick stays &amp; audit budget.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPlannerMode("manual")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              plannerMode === "manual"
                ? "border-primary bg-accent/40 shadow-xs ring-1 ring-primary"
                : "bg-card hover:border-primary/40"
            }`}
          >
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                plannerMode === "manual"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <PenSquare className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">Manual Trip Organizer</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Hand-pick verified Sri Lanka destinations, hotels &amp; days with live USD/LKR totals.
              </p>
            </div>
          </button>
        </div>

        {/* Manual Builder Mode */}
        {plannerMode === "manual" && <ManualTripBuilder onComplete={handleManualComplete} />}

        {/* Auto-Collapsible Preferences Bar / Form (AI Mode) */}
        {plannerMode === "ai" &&
          (plan && !formExpanded ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
              Trip settings:
            </span>
            <Badge variant="secondary">
              {days} {days === 1 ? "Day" : "Days"}
            </Badge>
            <Badge variant="outline">{selectedMonthName}</Badge>
            <Badge variant="outline">From {startCity}</Badge>
            <Badge variant="outline" className="capitalize">
              {budget} tier
            </Badge>
            <span className="hidden text-muted-foreground sm:inline">
              ·{" "}
              {interests
                .map((slug) => INTEREST_OPTIONS.find((o) => o.slug === slug)?.label ?? slug)
                .join(", ")}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFormExpanded(true)}
            className="h-8 gap-1.5 text-xs"
          >
            Edit preferences
            <ChevronDown className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-lg">Tell our agents about your trip</CardTitle>
            {plan && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFormExpanded(false)}
                className="h-8 gap-1 text-xs text-muted-foreground"
              >
                Collapse
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                {/* Days */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="plan-days" className="text-sm font-medium">
                    Trip length ({days} {days === 1 ? "day" : "days"})
                  </label>
                  <input
                    id="plan-days"
                    type="range"
                    min={1}
                    max={10}
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                    className="mt-2 accent-primary"
                  />
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>1 day</span>
                    <span>5 days</span>
                    <span>10 days</span>
                  </div>
                </div>

                {/* Start City */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="plan-city" className="text-sm font-medium">
                    Starting city
                  </label>
                  <select
                    id="plan-city"
                    value={startCity}
                    onChange={(e) => setStartCity(e.target.value)}
                    className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {START_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Month */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="plan-month" className="text-sm font-medium">
                    Travel month (monsoon-aware)
                  </label>
                  <select
                    id="plan-month"
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Interests */}
              <div className="space-y-2">
                <span className="text-sm font-medium">Interests (select one or more)</span>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((opt) => {
                    const active = interests.includes(opt.slug);
                    return (
                      <Button
                        key={opt.slug}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() => toggleInterest(opt.slug)}
                      >
                        {opt.label}
                      </Button>
                    );
                  })}
                </div>
              </div>

              {/* Budget */}
              <div className="space-y-2">
                <span className="text-sm font-medium">
                  Budget tier (controls stays &amp; transport)
                </span>
                <div className="grid gap-3 sm:grid-cols-3">
                  {BUDGET_OPTIONS.map((opt) => {
                    const active = budget === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setBudget(opt.value)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? "border-primary bg-accent/50 ring-1 ring-primary"
                            : "bg-background hover:border-primary/40"
                        }`}
                      >
                        <p className="text-sm font-semibold">{opt.label}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button type="submit" size="lg" disabled={loading}>
                <Sparkles className="h-4 w-4" />
                {loading
                  ? "4 Agents collaborating on your itinerary…"
                  : "Generate Multi-Agent Trip Plan"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ))}

      {/* Multi-Agent Progress Skeleton */}
      {plannerMode === "ai" && loading && (
        <Card className="border-primary/30 bg-accent/30">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Bot className="h-8 w-8 animate-pulse text-primary" />
            <p className="font-semibold">Running LangGraph Multi-Agent Pipeline…</p>
            <p className="max-w-lg text-xs text-muted-foreground">
              1. Route Scout querying places, routes &amp; stays → 2. Weather Guard checking
              Open-Meteo → 3. Itinerary Architect designing days → 4. Budget Critic auditing costs.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Generated Itinerary Travel Dashboard */}
      {plannerMode === "ai" && plan && !loading && (
        <div className="space-y-5">
          {/* Compact Banner + Scannable KPI Strip */}
          <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 p-5">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{plan.days} Days</Badge>
                  <Badge variant="secondary" className="capitalize">
                    {plan.budget} budget
                  </Badge>
                  <Badge variant="outline">
                    {MONTHS.find((m) => m.value === plan.month)?.name} · From {plan.start_city}
                  </Badge>
                  {plan.revisions > 0 && (
                    <Badge variant="secondary">Critic-revised ×{plan.revisions}</Badge>
                  )}
                </div>
                <h2 className="text-xl font-bold text-primary sm:text-2xl">{plan.title}</h2>
                <p className="max-w-3xl text-sm text-muted-foreground">{plan.summary}</p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPostcardOpen(true)}
                >
                  <ImageIcon className="h-4 w-4 text-primary" />
                  Postcard
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportBrochure}
                >
                  <FileText className="h-4 w-4 text-primary" />
                  Brochure PDF
                </Button>
                {savedShareToken && (
                  <>
                    <Button type="button" variant="outline" size="sm" onClick={copyShareUrl}>
                      <Share2 className="h-4 w-4 text-primary" />
                      Copy Share Link
                    </Button>
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/trips/${savedShareToken}`} target="_blank">
                        Open
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant={saved ? "outline" : "default"}
                  disabled={saving || saved}
                  onClick={handleSave}
                  className="shrink-0"
                >
                  {saved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4 text-primary" />
                      Saved
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-4 w-4" />
                      {saving ? "Saving…" : "Save to My Trips"}
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* 4 Quick Clickable KPI Tiles */}
            <div className="grid grid-cols-2 divide-x divide-y border-t bg-muted/25 text-xs sm:grid-cols-4 sm:divide-y-0">
              <button
                type="button"
                onClick={() => setActiveTab("budget")}
                className="flex items-center justify-between px-4 py-3 text-left transition-colors hover:bg-accent/30"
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
                className="flex items-center justify-between px-4 py-3 text-left transition-colors hover:bg-accent/30"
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
                onClick={() => setActiveTab("weather")}
                className="flex items-center justify-between px-4 py-3 text-left transition-colors hover:bg-accent/30"
              >
                <div>
                  <span className="text-muted-foreground">Live Weather Guard</span>
                  <p className="mt-0.5 text-base font-bold text-foreground">
                    {plan.weather_alerts.length}{" "}
                    {plan.weather_alerts.length === 1 ? "advisory" : "advisories"}
                  </p>
                </div>
                <CloudRain className="h-4 w-4 shrink-0 text-primary/70" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("trace")}
                className="flex items-center justify-between px-4 py-3 text-left transition-colors hover:bg-accent/30"
              >
                <div>
                  <span className="text-muted-foreground">LangGraph Trace</span>
                  <p className="mt-0.5 text-base font-bold text-foreground">
                    {plan.agent_trace.length} agent steps
                  </p>
                </div>
                <Bot className="h-4 w-4 shrink-0 text-primary/70" />
              </button>
            </div>
          </div>

          {/* Primary Workspace Tabs (Accessible ARIA Tablist) */}
          <div
            role="tablist"
            aria-label="Trip plan sections"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-muted/40 p-1.5"
          >
            {WORKSPACE_TABS.map((tab, idx) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabButtonRefs.current[idx] = el;
                  }}
                  role="tab"
                  id={`plan-tab-${tab.id}`}
                  aria-selected={isSelected}
                  aria-controls={`plan-panel-${tab.id}`}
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
                  {tab.id === "trace" && <Bot className="h-4 w-4 shrink-0" />}
                  <span>{tab.label}</span>
                  {tab.id === "budget" && (
                    <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                      ${Math.round(plan.budget_breakdown.total_usd)}
                    </span>
                  )}
                  {tab.id === "weather" && plan.weather_alerts.length > 0 && (
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">
                      {plan.weather_alerts.length}
                    </span>
                  )}
                  {tab.id === "trace" && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {plan.agent_trace.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* ================================================================= */}
          {/* TAB 1: DAY-BY-DAY SCHEDULE (FULL WIDTH, ZERO SCROLL FATIGUE)      */}
          {/* ================================================================= */}
          {activeTab === "schedule" && (
            <section
              role="tabpanel"
              id="plan-panel-schedule"
              aria-labelledby="plan-tab-schedule"
              className="space-y-4"
            >
              {/* Wrapping Day Pill Bar + Prev/Next Pager */}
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
                      aria-label="Previous day"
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
                      aria-label="Next day"
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Active Day Card OR All Days List */}
              {selectedDay === "all" ? (
                <div className="space-y-4">
                  {plan.itinerary.map((day) => (
                    <DayScheduleCard
                      key={day.day}
                      day={day}
                      onOpenOnMap={openDayOnMap}
                      onReplanDay={handleReplanDay}
                      replanningDay={replanningDay}
                    />
                  ))}
                </div>
              ) : activeDayObj ? (
                <div className="space-y-4">
                  <DayScheduleCard
                    day={activeDayObj}
                    onOpenOnMap={openDayOnMap}
                    onReplanDay={handleReplanDay}
                    replanningDay={replanningDay}
                  />

                  {/* Bottom Day-to-Day Quick Navigation */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 px-4 py-2.5 text-xs">
                    {prevDayObj ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedDay(prevDayObj.day)}
                        className="h-8 gap-1 text-xs"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Day {prevDayObj.day}: {prevDayObj.region_name}
                      </Button>
                    ) : (
                      <span className="px-2 text-muted-foreground">Start of trip</span>
                    )}

                    {nextDayObj ? (
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={() => setSelectedDay(nextDayObj.day)}
                        className="h-8 gap-1 text-xs"
                      >
                        Day {nextDayObj.day}: {nextDayObj.region_name}
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveTab("budget")}
                        className="h-8 gap-1 text-xs"
                      >
                        Review Full Budget →
                      </Button>
                    )}
                  </div>
                </div>
              ) : null}
            </section>
          )}

          {/* ================================================================= */}
          {/* TAB 2: FULL-WIDTH CALM ROUTE MAP WITH DAY HIGHLIGHTING            */}
          {/* ================================================================= */}
          {activeTab === "map" && (
            <section
              role="tabpanel"
              id="plan-panel-map"
              aria-labelledby="plan-tab-map"
              className="space-y-4"
            >
              {/* Day Highlight Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMapDayFilter("all")}
                    aria-pressed={mapDayFilter === "all"}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                      mapDayFilter === "all"
                        ? "border-primary bg-primary text-primary-foreground shadow-xs"
                        : "border-transparent bg-muted/50 text-foreground hover:border-border hover:bg-muted"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Full Route
                  </button>
                  {plan.itinerary.map((day) => {
                    const isSelected = mapDayFilter === day.day;
                    const dotColor = DAY_COLORS[(day.day - 1) % DAY_COLORS.length];
                    return (
                      <button
                        key={`map-day-${day.day}`}
                        type="button"
                        onClick={() => setMapDayFilter(day.day)}
                        aria-pressed={isSelected}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground shadow-xs"
                            : "border-transparent bg-muted/50 text-foreground hover:border-border hover:bg-muted"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full ring-1 ring-white/80"
                          style={{ backgroundColor: dotColor }}
                        />
                        Day {day.day}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Stops
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-900" /> Stays
                  </span>
                </div>
              </div>

              {/* Stable Full-Width Map */}
              <ItineraryMap
                itinerary={plan.itinerary}
                selectedDay={mapDayFilter}
                onSelectDay={(d) => setMapDayFilter(d)}
                heightPx={480}
              />

              {/* Compact Highlighted Day Summary Strip under the Map */}
              {mapSelectedDayObj && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-xs shadow-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-primary">
                      Day {mapSelectedDayObj.day} · {mapSelectedDayObj.region_name} —{" "}
                      {mapSelectedDayObj.title}
                    </p>
                    <p className="text-muted-foreground">
                      Stops: {mapSelectedDayObj.activities.map((a) => a.place_name).join(" → ")}
                      {mapSelectedDayObj.stay ? ` · Stay: ${mapSelectedDayObj.stay.name}` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setSelectedDay(mapSelectedDayObj.day);
                      setActiveTab("schedule");
                    }}
                  >
                    Open Day {mapSelectedDayObj.day} Details →
                  </Button>
                </div>
              )}
            </section>
          )}

          {/* ================================================================= */}
          {/* TAB 3: BUDGET BREAKDOWN & NIGHT-BY-NIGHT STAYS                    */}
          {/* ================================================================= */}
          {activeTab === "budget" && (
            <section
              role="tabpanel"
              id="plan-panel-budget"
              aria-labelledby="plan-tab-budget"
              className="grid gap-6 lg:grid-cols-12"
            >
              {/* Cost Breakdown Card */}
              <Card className="border-primary/25 lg:col-span-5">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Wallet className="h-5 w-5 text-primary" />
                    Estimated Budget Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="flex items-baseline justify-between border-b pb-3">
                    <span className="text-muted-foreground">Estimated Total (1 traveller)</span>
                    <div className="text-right">
                      <span className="text-2xl font-bold text-primary">
                        ${Math.round(plan.budget_breakdown.total_usd).toLocaleString()} USD
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        ≈ LKR {plan.budget_breakdown.total_lkr.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Proportional Stacked Cost Bar */}
                  <div className="space-y-1.5">
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        style={{ width: `${stayPct}%` }}
                        className="bg-emerald-600"
                        title={`Accommodation: ${stayPct}%`}
                      />
                      <div
                        style={{ width: `${mealsPct}%` }}
                        className="bg-amber-500"
                        title={`Meals & Tuk-Tuks: ${mealsPct}%`}
                      />
                      <div
                        style={{ width: `${transportPct}%` }}
                        className="bg-sky-600"
                        title={`Intercity Transport: ${transportPct}%`}
                      />
                      <div
                        style={{ width: `${feePct}%` }}
                        className="bg-violet-600"
                        title={`Entry Fees: ${feePct}%`}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-emerald-600" /> Stays ({stayPct}%)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-amber-500" /> Meals ({mealsPct}%)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-sky-600" /> Transport (
                        {transportPct}%)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-violet-600" /> Tickets ({feePct}%)
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-muted/60 p-3">
                      <span className="text-muted-foreground">
                        Accommodation ({plan.budget_breakdown.nights} nights)
                      </span>
                      <p className="mt-1 text-base font-semibold">
                        ${Math.round(plan.budget_breakdown.accommodation_usd)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-muted/60 p-3">
                      <span className="text-muted-foreground">Entry Fees (DB verified)</span>
                      <p className="mt-1 text-base font-semibold">
                        ${Math.round(plan.budget_breakdown.entry_fees_usd)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-muted/60 p-3">
                      <span className="text-muted-foreground">Intercity Transport</span>
                      <p className="mt-1 text-base font-semibold">
                        ${Math.round(plan.budget_breakdown.transport_usd)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-muted/60 p-3">
                      <span className="text-muted-foreground">Meals &amp; Local Tuk-Tuks</span>
                      <p className="mt-1 text-base font-semibold">
                        ${Math.round(plan.budget_breakdown.meals_and_misc_usd)}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{plan.budget_breakdown.notes}</p>
                </CardContent>
              </Card>

              {/* Night-by-Night Stays Card */}
              <Card className="lg:col-span-7">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <BedDouble className="h-5 w-5 text-primary" />
                    Night-by-Night Accommodations ({staysList.length} nights)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  {staysList.length === 0 ? (
                    <p className="text-muted-foreground">
                      This 1-day itinerary does not require an overnight stay.
                    </p>
                  ) : (
                    staysList.map((day) => {
                      const stay = day.stay!;
                      return (
                        <div
                          key={`stay-${day.day}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/80 p-3.5"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className="text-[11px]">
                                Night {day.day}
                              </Badge>
                              <span className="font-semibold text-foreground">{stay.name}</span>
                            </div>
                            <p className="capitalize text-muted-foreground">
                              {stay.town} · {stay.stay_type} · {day.region_name}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-primary">
                              ${Math.round(stay.price_per_night_usd)}/night
                            </span>
                            {safeExternalUrl(stay.check_live_prices_url) && (
                              <a
                                href={safeExternalUrl(stay.check_live_prices_url)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-[11px] font-medium text-primary hover:bg-accent"
                              >
                                Live rates
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </section>
          )}

          {/* ================================================================= */}
          {/* TAB 4: WEATHER GUARD, FOOD & RAINY-DAY BACKUPS                    */}
          {/* ================================================================= */}
          {activeTab === "weather" && (
            <section
              role="tabpanel"
              id="plan-panel-weather"
              aria-labelledby="plan-tab-weather"
              className="space-y-5"
            >
              <Card className="border-primary/20">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CloudRain className="h-5 w-5 text-primary" />
                    Season &amp; Live Weather Guard (Open-Meteo)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="text-foreground/90">{plan.season_summary}</p>
                  <div className="space-y-2">
                    {plan.weather_alerts.map((alert) => (
                      <div
                        key={alert}
                        className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-foreground"
                      >
                        <Umbrella className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <span>{alert}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <Calendar className="h-4 w-4 text-primary" />
                  Daily Food, Local Etiquette &amp; Rainy-Day Backups
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {plan.itinerary.map((day) => (
                    <Card key={`tip-${day.day}`} className="bg-card">
                      <CardHeader className="pb-2 pt-4">
                        <CardTitle className="flex items-center gap-2 text-sm">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor: DAY_COLORS[(day.day - 1) % DAY_COLORS.length],
                            }}
                          />
                          Day {day.day} · {day.region_name}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1.5 text-xs">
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
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ================================================================= */}
          {/* TAB 5: LANGGRAPH MULTI-AGENT EXECUTION TRACE                      */}
          {/* ================================================================= */}
          {activeTab === "trace" && (
            <section
              role="tabpanel"
              id="plan-panel-trace"
              aria-labelledby="plan-tab-trace"
            >
              <Card className="bg-muted/20">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Bot className="h-5 w-5 text-primary" />
                    LangGraph Multi-Agent Execution Trace ({plan.agent_trace.length} steps)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {plan.agent_trace.map((step, i) => (
                    <div key={i} className="rounded-xl border bg-card p-4 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-primary">
                          {i + 1}. {step.agent}
                        </span>
                        <Badge variant="outline" className="font-normal">
                          {step.action}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-foreground/90">{step.summary}</p>
                      {step.tools_called && step.tools_called.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {step.tools_called.map((t, j) => (
                            <code
                              key={j}
                              className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                            >
                              {t}
                            </code>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </section>
          )}
          {/* AI Trip Postcard Modal */}
          <TripPostcardModal
            open={postcardOpen}
            onClose={() => setPostcardOpen(false)}
            plan={plan}
          />
        </div>
      )}
      </div>
    </div>
  );
}
