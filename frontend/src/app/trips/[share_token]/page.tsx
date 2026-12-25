// /trips/[share_token] — Public read-only shared itinerary page (no login required!).
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SharedTripView } from "@/components/shared-trip-view";
import { getSharedItinerary } from "@/lib/api/client";

type Props = {
  params: Promise<{ share_token: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { share_token } = await params;
  const shared = await getSharedItinerary(share_token);
  if (!shared) return { title: "Shared Trip Not Found — Tour Sri" };
  return {
    title: `${shared.title} — Shared Sri Lanka Trip · Tour Sri`,
    description: shared.plan.summary,
  };
}

export default async function SharedTripPage({ params }: Props) {
  const { share_token } = await params;
  const shared = await getSharedItinerary(share_token);

  if (!shared) {
    notFound();
  }

  return <SharedTripView shared={shared} />;
}
