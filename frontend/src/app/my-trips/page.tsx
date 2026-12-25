"use client";
// /my-trips — Saved Places & Saved LangGraph AI Itineraries with Sprint C Proactive Weather Guardian,
// 1-click Event-Driven AI Re-Plan & Save, Public Share Links, and Vintage Trip Postcards.

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CloudRain,
  CloudSun,
  Compass,
  ExternalLink,
  FileText,
  Heart,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  Umbrella,
} from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { PageHero } from "@/components/page-hero";
import { PlaceCard } from "@/components/place-card";
import { useToast } from "@/components/toast-provider";
import { TripPostcardModal } from "@/components/trip-postcard-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ApiError,
  deleteItinerary,
  getItineraryWeatherAlerts,
  getMyItineraries,
  replanTripDay,
  updateItinerary,
  type ItineraryWeatherCheckOut,
  type SavedItineraryOut,
  type TripPlanResponse,
} from "@/lib/api/client";
import { exportItineraryBrochurePdf } from "@/lib/export-itinerary-pdf";

export default function MyTripsPage() {
  const { user, loading, favourites, toggleFavourite } = useAuth();
  const { success, info, error } = useToast();
  const [itineraries, setItineraries] = useState<SavedItineraryOut[]>([]);
  const [loadingItins, setLoadingItins] = useState(false);

  // Sprint C Proactive Weather Guardian & Postcard state
  const [weatherById, setWeatherById] = useState<Record<number, ItineraryWeatherCheckOut>>({});
  const [checkingWeatherId, setCheckingWeatherId] = useState<number | null>(null);
  const [replanningKey, setReplanningKey] = useState<string | null>(null);
  const [postcardPlan, setPostcardPlan] = useState<TripPlanResponse | null>(null);

  useEffect(() => {
    if (!user) {
      setItineraries([]);
      return;
    }
    setLoadingItins(true);
    getMyItineraries()
      .then(setItineraries)
      .catch(() => setItineraries([]))
      .finally(() => setLoadingItins(false));
  }, [user]);

  async function handleCopyShareLink(shareToken: string) {
    const url = `${window.location.origin}/trips/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      success("Public Share Link copied!", "Anyone with this link can view your itinerary.");
    } catch {
      info("Public Share Link", url);
    }
  }

  async function handleCheckLiveWeather(itinId: number) {
    setCheckingWeatherId(itinId);
    try {
      const report = await getItineraryWeatherAlerts(itinId);
      setWeatherById((prev) => ({ ...prev, [itinId]: report }));
      if (report.rain_alert_count > 0) {
        info(
          `Rain detected on ${report.rain_alert_count} day(s)!`,
          "Click 'AI Re-Plan & Save' on any rainy day to switch to sheltered backups.",
        );
      } else {
        success("Clear skies ahead!", `Checked live weather across ${report.checked_days} day(s).`);
      }
    } catch (err) {
      error("Weather check failed", err instanceof ApiError ? err.message : "Please try again.");
    } finally {
      setCheckingWeatherId(null);
    }
  }

  async function handleProactiveReplan(
    itin: SavedItineraryOut,
    dayNumber: number,
    reason: string,
  ) {
    const key = `${itin.id}-${dayNumber}`;
    setReplanningKey(key);
    try {
      const currentPlan = itin.data as unknown as TripPlanResponse;
      const replanned = await replanTripDay({
        plan: currentPlan,
        day_number: dayNumber,
        reason,
      });
      const persisted = await updateItinerary(itin.id, { plan: replanned });
      setItineraries((prev) => prev.map((item) => (item.id === itin.id ? persisted : item)));
      success(
        `Day ${dayNumber} re-planned & saved!`,
        `Updated budget: $${Math.round(replanned.budget_breakdown.total_usd).toLocaleString()} USD.`,
      );
    } catch (err) {
      error("AI Re-Plan failed", err instanceof ApiError ? err.message : "Please try again.");
    } finally {
      setReplanningKey(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 text-sm text-muted-foreground">
        Loading your trips and saved places…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card>
          <CardContent className="space-y-4 p-8">
            <Heart className="mx-auto h-10 w-10 text-primary" />
            <h1 className="font-display text-2xl font-semibold">Sign in to view My Trips</h1>
            <p className="text-sm text-muted-foreground">
              Save your favourite Sri Lankan destinations and AI-generated trip plans in one place.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Button asChild>
                <Link href="/login?next=/my-trips">Login</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/register">Create account</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHero
        eyebrow="Personal Collection"
        sinhalaTag="මගේ චාරිකා"
        title="My Trips & Saved Places"
        subtitle={`Signed in as ${user.display_name} (${user.email}). Share itineraries publicly, download Sri Lanka postcards, or run live Proactive Weather Checks.`}
        backgroundImage="/scenes/yala.jpg"
        stats={[
          `${itineraries.length} Saved Itineraries`,
          `${favourites.length} Saved Destinations`,
          "Proactive Weather Guardian",
        ]}
        actions={
          <Button asChild variant="gold" className="rounded-full">
            <Link href="/plan">
              <Sparkles className="h-4 w-4" />
              Plan a new trip
            </Link>
          </Button>
        }
      />

      <div className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6">
        {/* Saved AI Itineraries */}
        <section aria-labelledby="itineraries-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="itineraries-heading"
              className="flex items-center gap-2 font-display text-2xl font-semibold"
            >
              <Calendar className="h-5 w-5 text-primary" />
              Saved AI Itineraries ({itineraries.length})
            </h2>
            <Button asChild size="sm">
              <Link href="/plan">
                <Sparkles className="h-4 w-4" />
                Plan a new trip
              </Link>
            </Button>
          </div>

          {loadingItins ? (
            <p className="text-sm text-muted-foreground">Loading saved itineraries…</p>
          ) : itineraries.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 p-8 text-center">
                <p className="font-display text-lg font-semibold">No saved trip plans yet.</p>
                <p className="text-sm text-muted-foreground">
                  Use the 4-agent AI Trip Planner to create a custom day-by-day route with stays and
                  budget breakdown.
                </p>
                <Button asChild size="sm">
                  <Link href="/plan">Open Trip Planner</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {itineraries.map((itin) => {
                const plan = itin.data as unknown as TripPlanResponse;
                const weatherReport = weatherById[itin.id];
                const isCheckingWeather = checkingWeatherId === itin.id;

                return (
                  <Card key={itin.id} className="transition-shadow hover:shadow-md">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-xl text-primary">{itin.title}</CardTitle>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Badge variant="secondary">{itin.days} days</Badge>
                            {plan?.budget && (
                              <Badge variant="outline" className="capitalize">
                                {plan.budget} budget
                              </Badge>
                            )}
                            {plan?.budget_breakdown && (
                              <Badge variant="gold">
                                ~${Math.round(plan.budget_breakdown.total_usd)} USD
                              </Badge>
                            )}
                            {plan?.revisions > 0 && (
                              <Badge variant="outline">Re-planned ×{plan.revisions}</Badge>
                            )}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Delete itinerary"
                          className="text-muted-foreground hover:text-red-600"
                          onClick={async () => {
                            try {
                              await deleteItinerary(itin.id);
                              setItineraries((prev) => prev.filter((item) => item.id !== itin.id));
                              info("Itinerary deleted", `"${itin.title}" was removed.`);
                            } catch {
                              error("Delete failed", "Could not delete itinerary.");
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      {/* Sprint C Action Toolbar */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isCheckingWeather}
                          onClick={() => handleCheckLiveWeather(itin.id)}
                          className="h-7 px-2.5 text-xs"
                        >
                          {isCheckingWeather ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CloudRain className="h-3.5 w-3.5 text-primary" />
                          )}
                          Check Live Weather
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyShareLink(itin.share_token)}
                          className="h-7 px-2.5 text-xs"
                        >
                          <Share2 className="h-3.5 w-3.5 text-primary" />
                          Copy Share Link
                        </Button>

                        <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-xs">
                          <Link href={`/trips/${itin.share_token}`} target="_blank">
                            View Shared
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </Button>

                        {plan?.itinerary && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setPostcardPlan(plan)}
                              className="h-7 px-2.5 text-xs"
                            >
                              <ImageIcon className="h-3.5 w-3.5 text-primary" />
                              Postcard
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const opened = exportItineraryBrochurePdf(plan, {
                                  sharedBy: user.display_name,
                                });
                                if (!opened) {
                                  error(
                                    "Popup blocked",
                                    "Allow popups to open the A4 Travel Brochure PDF exporter.",
                                  );
                                }
                              }}
                              className="h-7 px-2.5 text-xs"
                            >
                              <FileText className="h-3.5 w-3.5 text-primary" />
                              Brochure PDF
                            </Button>
                          </>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 text-sm">
                      {plan?.summary && (
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {plan.summary}
                        </p>
                      )}

                      {/* Proactive Weather Guardian — Visual Day Weather Cards */}
                      {weatherReport && (() => {
                        const temps = weatherReport.days
                          .map((d) => d.temperature_c)
                          .filter((t): t is number => typeof t === "number");
                        const avgTemp =
                          temps.length > 0
                            ? Math.round(temps.reduce((a, b) => a + b, 0) / temps.length)
                            : null;
                        const hasRain = weatherReport.rain_alert_count > 0;

                        return (
                          <div
                            className={`overflow-hidden rounded-2xl border ${
                              hasRain
                                ? "border-amber-500/40 bg-gradient-to-b from-amber-500/10 via-card to-card"
                                : "border-emerald-500/30 bg-gradient-to-b from-emerald-500/10 via-card to-card"
                            }`}
                          >
                            {/* Guardian Summary Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-xs">
                              <div className="flex items-center gap-2">
                                {hasRain ? (
                                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                  </span>
                                ) : (
                                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <div>
                                  <p className="font-semibold text-foreground">
                                    Proactive Weather Guardian
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    Open-Meteo live radar · {weatherReport.checked_days} stops
                                    {avgTemp !== null ? ` · Avg ${avgTemp}°C` : ""}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {hasRain ? (
                                  <Badge variant="gold">
                                    {weatherReport.rain_alert_count} Rain Alert(s)
                                  </Badge>
                                ) : (
                                  <Badge variant="secondary" className="gap-1">
                                    <Sun className="h-3 w-3 text-emerald-600" />
                                    All Clear
                                  </Badge>
                                )}
                                <button
                                  type="button"
                                  title="Refresh live weather"
                                  disabled={isCheckingWeather}
                                  onClick={() => handleCheckLiveWeather(itin.id)}
                                  className="rounded-md border bg-card p-1 text-muted-foreground transition-colors hover:text-primary"
                                >
                                  <RefreshCw
                                    className={`h-3.5 w-3.5 ${isCheckingWeather ? "animate-spin" : ""}`}
                                  />
                                </button>
                              </div>
                            </div>

                            {/* Visual Day Weather Tiles Grid */}
                            <div className="grid gap-2.5 p-3 sm:grid-cols-2">
                              {weatherReport.days.map((wd) => {
                                const rKey = `${itin.id}-${wd.day}`;
                                const isReplanning = replanningKey === rKey;

                                return (
                                  <div
                                    key={wd.day}
                                    className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-xs transition-all ${
                                      wd.rain_risk
                                        ? "border-amber-500/50 bg-amber-500/10 shadow-xs"
                                        : "border-border/80 bg-background/80"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <span
                                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                            wd.rain_risk
                                              ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                                              : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                          }`}
                                        >
                                          Day {wd.day}
                                        </span>
                                        <p className="mt-1 truncate text-sm font-semibold text-foreground">
                                          {wd.base_town}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                          {wd.condition ?? "Live reading"}
                                        </p>
                                      </div>

                                      <div className="flex flex-col items-end">
                                        <span
                                          className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                                            wd.rain_risk
                                              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                          }`}
                                        >
                                          {wd.rain_risk ? (
                                            <Umbrella className="h-4 w-4" />
                                          ) : (
                                            <CloudSun className="h-4 w-4" />
                                          )}
                                        </span>
                                        {typeof wd.temperature_c === "number" && (
                                          <span className="mt-1 text-base font-bold tabular-nums text-foreground">
                                            {Math.round(wd.temperature_c)}°C
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                                      {wd.rain_risk
                                        ? "Rain or showers detected near this stop — indoor backup recommended."
                                        : "Comfortable conditions for outdoor sightseeing."}
                                    </p>

                                    {wd.rain_risk && wd.recommended_action && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="gold"
                                        disabled={replanningKey !== null}
                                        onClick={() =>
                                          handleProactiveReplan(
                                            itin,
                                            wd.day,
                                            wd.recommended_action!,
                                          )
                                        }
                                        className="h-8 w-full justify-center text-[11px]"
                                      >
                                        {isReplanning ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <Sparkles className="h-3.5 w-3.5" />
                                        )}
                                        {isReplanning
                                          ? "AI Re-planning…"
                                          : `AI Re-Plan Day ${wd.day} & Save`}
                                      </Button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {plan?.itinerary && (
                        <ol className="space-y-1.5 border-t pt-3 text-xs">
                          {plan.itinerary.map((d) => (
                            <li key={d.day} className="flex items-baseline justify-between gap-2">
                              <span>
                                <strong>Day {d.day}:</strong> {d.title}
                              </span>
                              {d.stay && (
                                <span className="shrink-0 text-muted-foreground">
                                  {d.stay.name}
                                </span>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Saved Places */}
        <section aria-labelledby="saved-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="saved-heading"
              className="flex items-center gap-2 font-display text-2xl font-semibold"
            >
              <Heart className="h-5 w-5 text-primary" />
              Saved places ({favourites.length})
            </h2>
            <Button asChild variant="outline" size="sm">
              <Link href="/destinations">
                <Compass className="h-4 w-4" />
                Explore more
              </Link>
            </Button>
          </div>

          {favourites.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 p-8 text-center">
                <p className="font-display text-lg font-semibold">
                  You haven&apos;t saved any destinations yet.
                </p>
                <p className="text-sm text-muted-foreground">
                  Open any destination page (like Sigiriya or Galle Fort) and click{" "}
                  <strong>Save place</strong>.
                </p>
                <Button asChild size="sm">
                  <Link href="/destinations">Browse destinations</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {favourites.map((place) => (
                <div key={place.id} className="flex flex-col gap-2">
                  <PlaceCard place={place} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-end text-xs text-muted-foreground hover:text-red-600"
                    onClick={async () => {
                      try {
                        await toggleFavourite(place.id);
                        info(
                          "Removed from My Trips",
                          `${place.name} was removed from your saved list.`,
                        );
                      } catch {
                        error("Could not remove place", "Please try again.");
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove from saved
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Postcard Modal for any saved trip */}
      {postcardPlan && (
        <TripPostcardModal
          open={true}
          onClose={() => setPostcardPlan(null)}
          plan={postcardPlan}
        />
      )}
    </div>
  );
}
