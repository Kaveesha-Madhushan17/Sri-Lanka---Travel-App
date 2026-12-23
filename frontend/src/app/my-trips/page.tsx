"use client";
// /my-trips — Shows the logged-in user's saved favourite places (and saved AI itineraries in Phase 6).

import Link from "next/link";
import { Compass, Heart, Trash2 } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { PlaceCard } from "@/components/place-card";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function MyTripsPage() {
  const { user, loading, favourites, toggleFavourite } = useAuth();
  const { info, error } = useToast();

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 text-sm text-muted-foreground">
        Loading your saved places…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card>
          <CardContent className="space-y-4 p-8">
            <Heart className="mx-auto h-10 w-10 text-primary" />
            <h1 className="text-2xl font-bold">Sign in to view My Trips</h1>
            <p className="text-sm text-muted-foreground">
              Save your favourite Sri Lankan destinations and build custom trip plans in one place.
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
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          My Trips &amp; Saved Places
        </h1>
        <p className="text-muted-foreground">
          Signed in as <span className="font-medium text-foreground">{user.display_name}</span> (
          {user.email})
        </p>
      </header>

      <section aria-labelledby="saved-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="saved-heading" className="flex items-center gap-2 text-xl font-semibold">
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
              <p className="font-medium">You haven&apos;t saved any destinations yet.</p>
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
                  className="self-end text-xs text-muted-foreground hover:text-red-700"
                  onClick={async () => {
                    try {
                      await toggleFavourite(place.id);
                      info("Removed from My Trips", `${place.name} was removed from your saved list.`);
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
  );
}
