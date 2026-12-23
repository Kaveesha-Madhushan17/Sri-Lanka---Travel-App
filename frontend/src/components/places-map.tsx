"use client";
// Leaflet map component. Must ONLY be imported on the client via
// `next/dynamic(..., { ssr: false })` because Leaflet accesses `window` on import.
// Leaflet's CSS is loaded globally in `app/layout.tsx`.

import Link from "next/link";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";

import { Badge } from "@/components/ui/badge";
import type { PlaceSummary } from "@/lib/api/client";
import { CATEGORY_COLORS } from "@/lib/constants";

export function getPlaceMarkerColor(place: PlaceSummary): string {
  const primarySlug = place.categories[0]?.slug ?? "";
  return CATEGORY_COLORS[primarySlug] ?? "#1f6f4a";
}

// Centre of Sri Lanka so the whole island is visible on initial load.
const SRI_LANKA_CENTER: [number, number] = [7.8731, 80.7718];

export default function PlacesMap({ places }: { places: PlaceSummary[] }) {
  return (
    <MapContainer
      center={SRI_LANKA_CENTER}
      zoom={8}
      scrollWheelZoom
      className="h-[620px] w-full rounded-xl border shadow-sm z-0"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {places.map((place) => {
        const color = getPlaceMarkerColor(place);
        return (
          <CircleMarker
            key={place.slug}
            center={[place.latitude, place.longitude]}
            radius={9}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: color,
              fillOpacity: 0.92,
            }}
          >
            <Popup>
              <div className="max-w-[220px] space-y-1.5 text-sm">
                <p className="text-xs font-medium text-muted-foreground">{place.region.name}</p>
                <p className="font-semibold leading-snug">{place.name}</p>
                <p className="text-xs text-muted-foreground">{place.short_description}</p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {place.categories.map((cat) => (
                    <Badge key={cat.slug} variant="secondary" className="text-[10px]">
                      {cat.name}
                    </Badge>
                  ))}
                </div>
                <div className="pt-1">
                  <Link
                    href={`/destinations/${place.slug}`}
                    className="inline-block text-xs font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    View guide &amp; fees →
                  </Link>
                </div>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
