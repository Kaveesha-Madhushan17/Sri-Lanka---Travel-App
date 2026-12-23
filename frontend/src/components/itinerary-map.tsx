"use client";
// Interactive Leaflet Route Map for generated Trip Planner itineraries.
// Loaded via `next/dynamic(..., { ssr: false })` because Leaflet requires `window`.
// Leaflet's CSS is loaded globally in `app/layout.tsx` so tiles never render unstyled
// when switching into the Route Map tab.

import L from "leaflet";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";

import type { ItineraryDay } from "@/lib/api/client";
import { DAY_COLORS } from "@/lib/constants";

type MapStop = {
  key: string;
  day: number;
  label: string;
  sublabel: string;
  slug: string | null;
  lat: number;
  lng: number;
  kind: "activity" | "stay";
};

type ItineraryMapProps = {
  itinerary: ItineraryDay[];
  selectedDay?: number | "all";
  onSelectDay?: (day: number) => void;
  heightPx?: number;
};

const SRI_LANKA_CENTER: [number, number] = [7.8731, 80.7718];
const SRI_LANKA_MAX_BOUNDS: [[number, number], [number, number]] = [
  [5.4, 78.8],
  [10.4, 82.6],
];

/**
 * Ensures Leaflet measures the container BEFORE fitting route bounds once per itinerary.
 * Never triggers involuntary jumps when clicking day filters.
 */
function MapStabilizer({
  allCoords,
  itineraryKey,
}: {
  allCoords: [number, number][];
  itineraryKey: string;
}) {
  const map = useMap();
  const fittedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const container = map.getContainer();
    const invalidate = () => {
      map.invalidateSize({ animate: false });
    };

    const observer = new ResizeObserver(invalidate);
    observer.observe(container);

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });

      if (fittedKeyRef.current === itineraryKey) return;
      fittedKeyRef.current = itineraryKey;

      if (allCoords.length === 0) {
        map.setView(SRI_LANKA_CENTER, 7, { animate: false });
        return;
      }

      if (allCoords.length === 1) {
        map.setView(allCoords[0], 10, { animate: false });
        return;
      }

      const bounds = L.latLngBounds(allCoords);
      if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
        map.setView(allCoords[0], 10, { animate: false });
        return;
      }

      map.fitBounds(bounds, {
        padding: [40, 40],
        maxZoom: 9,
        animate: false,
      });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [map, allCoords, itineraryKey]);

  return null;
}

export default function ItineraryMap({
  itinerary,
  selectedDay = "all",
  onSelectDay,
  heightPx = 480,
}: ItineraryMapProps) {
  const { stops, allCoords, allActivityPositions, itineraryKey } = useMemo(() => {
    const list: MapStop[] = [];
    for (const day of itinerary) {
      for (let i = 0; i < day.activities.length; i++) {
        const act = day.activities[i];
        if (act.latitude != null && act.longitude != null) {
          list.push({
            key: `d${day.day}-a${i}-${act.place_name}`,
            day: day.day,
            label: act.place_name,
            sublabel: `Day ${day.day} · ${act.time_of_day}`,
            slug: act.place_slug ?? null,
            lat: act.latitude,
            lng: act.longitude,
            kind: "activity",
          });
        }
      }
      if (day.stay && day.stay.latitude != null && day.stay.longitude != null) {
        list.push({
          key: `d${day.day}-stay-${day.stay.name}`,
          day: day.day,
          label: `Stay: ${day.stay.name}`,
          sublabel: `Night ${day.day} · ~$${Math.round(day.stay.price_per_night_usd)}/night`,
          slug: null,
          lat: day.stay.latitude,
          lng: day.stay.longitude,
          kind: "stay",
        });
      }
    }

    const coords: [number, number][] = list.map((s) => [s.lat, s.lng]);
    const actCoords: [number, number][] = list
      .filter((s) => s.kind === "activity")
      .map((s) => [s.lat, s.lng]);
    const key = list.map((s) => `${s.day}:${s.lat.toFixed(3)},${s.lng.toFixed(3)}`).join("|");

    return {
      stops: list,
      allCoords: coords,
      allActivityPositions: actCoords,
      itineraryKey: key,
    };
  }, [itinerary]);

  const activeDayPositions: [number, number][] = useMemo(() => {
    if (selectedDay === "all") return [];
    return stops.filter((s) => s.day === selectedDay).map((s) => [s.lat, s.lng]);
  }, [stops, selectedDay]);

  const activeDayColor =
    selectedDay === "all"
      ? "#1f6f4a"
      : DAY_COLORS[(selectedDay - 1) % DAY_COLORS.length];

  // Render dimmed markers underneath active-day markers so highlighted pins stay clickable on top.
  const orderedStops = useMemo(() => {
    return [...stops].sort((a, b) => {
      const aActive = selectedDay === "all" || a.day === selectedDay ? 1 : 0;
      const bActive = selectedDay === "all" || b.day === selectedDay ? 1 : 0;
      return aActive - bActive;
    });
  }, [stops, selectedDay]);

  return (
    <div className="relative isolate overflow-hidden rounded-xl border bg-muted/30 shadow-sm">
      <MapContainer
        center={SRI_LANKA_CENTER}
        zoom={7}
        minZoom={7}
        maxZoom={16}
        maxBounds={SRI_LANKA_MAX_BOUNDS}
        maxBoundsViscosity={0.9}
        scrollWheelZoom={false}
        style={{ height: `${heightPx}px`, width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapStabilizer allCoords={allCoords} itineraryKey={itineraryKey} />

        {/* Full trip route polyline */}
        {allActivityPositions.length >= 2 && (
          <Polyline
            positions={allActivityPositions}
            pathOptions={{
              color: "#1f6f4a",
              weight: selectedDay === "all" ? 3 : 2,
              dashArray: "6 6",
              opacity: selectedDay === "all" ? 0.85 : 0.3,
            }}
          />
        )}

        {/* Active day highlight polyline */}
        {selectedDay !== "all" && activeDayPositions.length >= 2 && (
          <Polyline
            positions={activeDayPositions}
            pathOptions={{
              color: activeDayColor,
              weight: 4,
              opacity: 0.92,
            }}
          />
        )}

        {orderedStops.map((stop) => {
          const isHighlighted = selectedDay === "all" || stop.day === selectedDay;
          const baseColor =
            stop.kind === "stay"
              ? "#0f172a"
              : DAY_COLORS[(stop.day - 1) % DAY_COLORS.length];

          const radius =
            stop.kind === "stay"
              ? isHighlighted
                ? 7
                : 5
              : isHighlighted
                ? selectedDay === "all"
                  ? 9
                  : 11
                : 6;

          return (
            <CircleMarker
              key={stop.key}
              center={[stop.lat, stop.lng]}
              radius={radius}
              pathOptions={{
                color: "#ffffff",
                weight: isHighlighted ? 2.5 : 1.5,
                opacity: isHighlighted ? 1 : 0.45,
                fillColor: baseColor,
                fillOpacity: isHighlighted ? 0.95 : 0.35,
              }}
              eventHandlers={{
                click: () => {
                  if (onSelectDay) onSelectDay(stop.day);
                },
              }}
            >
              <Tooltip direction="top" offset={[0, -6]}>
                Day {stop.day}: {stop.label}
              </Tooltip>
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-foreground">{stop.label}</p>
                  <p className="text-muted-foreground">{stop.sublabel}</p>
                  {stop.slug && (
                    <Link
                      href={`/destinations/${stop.slug}`}
                      className="inline-block font-semibold text-primary hover:underline"
                    >
                      Destination guide →
                    </Link>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
