"use client";
// Save / Unsave (Favourite) toggle button used on /destinations/[slug].

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";

export function FavouriteButton({ placeId, slug }: { placeId: number; slug: string }) {
  const { user, favouriteIds, toggleFavourite } = useAuth();
  const { success, info, error } = useToast();
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const saved = favouriteIds.has(placeId);

  async function handleClick() {
    if (!user) {
      info("Sign in required", "Log in to save places to My Trips.");
      router.push(`/login?next=${encodeURIComponent(`/destinations/${slug}`)}`);
      return;
    }
    setBusy(true);
    try {
      const nowSaved = await toggleFavourite(placeId);
      if (nowSaved) {
        success("Saved to My Trips", "You can view this destination anytime in My Trips.");
      } else {
        info("Removed from My Trips", "Destination removed from your saved list.");
      }
    } catch {
      error("Could not update saved places", "Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant={saved ? "default" : "outline"}
      size="sm"
      disabled={busy}
      onClick={handleClick}
      aria-pressed={saved}
    >
      <Heart className={`h-4 w-4 ${saved ? "fill-current" : ""}`} />
      {saved ? "Saved in My Trips" : "Save place"}
    </Button>
  );
}
