"use client";
// /my-trips — Shows the logged-in user's Saved Places AND Saved LangGraph AI Itineraries.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Calendar, Compass, Heart, Sparkles, Trash2 } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { PageHero } from "@/components/page-hero";
import { PlaceCard } from "@/components/place-card";
import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deleteItinerary,
  getMyItineraries,
  type SavedItineraryOut,
  type TripPlanResponse,
} from "@/lib/api/client";

export default function MyTripsPage() {
  const { user, loading, favourites, toggleFavourite } = useAuth();
  const { info, error } = useToast();
  const [itineraries, setItineraries] = useState<SavedItineraryOut[]>([]);
  const [loadingItins, setLoadingItins] = useState(false);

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
        subtitle={`Signed in as ${user.display_name} (${user.email}). Your bookmarked places and multi-agent AI itineraries live here.`}
        backgroundImage="/scenes/yala.jpg"
        stats={[
          `${itineraries.length} Saved Itineraries`,
          `${favourites.length} Saved Destinations`,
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
            <div className="grid gap-5 md:grid-cols-2">
              {itineraries.map((itin) => {
                const plan = itin.data as unknown as TripPlanResponse;
                return (
                  <Card key={itin.id} className="transition-shadow hover:shadow-md">
                    <CardHeader className="pb-2">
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
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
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
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      {plan?.summary && (
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {plan.summary}
                        </p>
                      )}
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
    </div>
  );
}
