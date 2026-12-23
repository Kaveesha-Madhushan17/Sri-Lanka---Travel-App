"use client";
// Save / Unsave (Favourite) toggle button used on /destinations/[slug].

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";

export function FavouriteButton({ placeId, slug }: { placeId: number; slug: string }) {
  const { user, favouriteIds, toggleFavourite } = useAuth();
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const saved = favouriteIds.has(placeId);

  async function handleClick() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/destinations/${slug}`)}`);
      return;
    }
    setBusy(true);
    try {
      await toggleFavourite(placeId);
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
