"use client";
// Live Weather Widget shown on /destinations/[slug].
// Calls our FastAPI backend (`GET /api/v1/weather?lat=&lng=`), which proxies
// Open-Meteo and caches results in memory for 20 minutes.

import { useEffect, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getWeather, type WeatherOut } from "@/lib/api/client";

const WEATHER_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  "cloud-fog": CloudFog,
  "cloud-drizzle": CloudDrizzle,
  "cloud-rain": CloudRain,
  "cloud-snow": CloudSnow,
  "cloud-lightning": CloudLightning,
};

type State =
  | { kind: "loading" }
  | { kind: "ok"; data: WeatherOut }
  | { kind: "error" };

export function WeatherWidget({
  lat,
  lng,
  placeName,
}: {
  lat: number;
  lng: number;
  placeName: string;
}) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    getWeather(lat, lng)
      .then((data) => {
        if (!cancelled) setState({ kind: "ok", data });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [lat, lng]);

  return (
    <Card className="border-primary/25 bg-card">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Thermometer className="h-4 w-4 text-primary" />
          Today&apos;s weather near {placeName}
        </CardTitle>
        {state.kind === "ok" && (
          <Badge variant="outline" className="text-[11px] font-normal">
            {state.data.cached ? "Cached (20 min TTL)" : "Live · Open-Meteo"}
          </Badge>
        )}
      </CardHeader>

      <CardContent aria-live="polite">
        {state.kind === "loading" && (
          <p className="text-sm text-muted-foreground">Loading live weather…</p>
        )}

        {state.kind === "error" && (
          <p className="text-sm text-muted-foreground">
            Live weather is temporarily unavailable right now.
          </p>
        )}

        {state.kind === "ok" && (() => {
          const Icon = WEATHER_ICONS[state.data.icon] ?? Cloud;
          return (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-primary">
                  <Icon className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-2xl font-bold leading-tight">
                    {Math.round(state.data.temperature_c)}°C
                  </p>
                  <p className="text-sm text-muted-foreground">{state.data.condition}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
                <div>
                  <span className="block text-xs">Feels like</span>
                  <span className="font-medium text-foreground">
                    {Math.round(state.data.feels_like_c)}°C
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Droplets className="h-4 w-4 text-primary" />
                  <div>
                    <span className="block text-xs">Humidity</span>
                    <span className="font-medium text-foreground">
                      {state.data.humidity_percent}%
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Wind className="h-4 w-4 text-primary" />
                  <div>
                    <span className="block text-xs">Wind</span>
                    <span className="font-medium text-foreground">
                      {Math.round(state.data.wind_speed_kmh)} km/h
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </CardContent>
    </Card>
  );
}
