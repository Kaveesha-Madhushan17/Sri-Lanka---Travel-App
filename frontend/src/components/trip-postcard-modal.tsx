"use client";
// AI Trip Postcard Studio — renders a crisp 1600x1000 high-resolution downloadable
// Sri Lanka travel postcard PNG on HTML5 Canvas using real Tour Sri photography,
// postal stamp art, route stops, and budget summary (100% free, zero paid API cost!).

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Image as ImageIcon, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { TripPlanResponse } from "@/lib/api/client";
import { MONTHS } from "@/lib/constants";
import { SCENES } from "@/lib/scenes";

type PostcardTheme = {
  id: "emerald" | "sunset" | "obsidian";
  label: string;
  gradStart: string;
  gradEnd: string;
  accent: string;
};

const THEMES: PostcardTheme[] = [
  {
    id: "emerald",
    label: "Ceylon Sanctuary",
    gradStart: "rgba(9, 28, 19, 0.92)",
    gradEnd: "rgba(20, 83, 60, 0.25)",
    accent: "#fbbf24",
  },
  {
    id: "sunset",
    label: "Golden Heritage",
    gradStart: "rgba(38, 18, 8, 0.92)",
    gradEnd: "rgba(180, 83, 9, 0.22)",
    accent: "#fde047",
  },
  {
    id: "obsidian",
    label: "Nocturnal Cinema",
    gradStart: "rgba(7, 13, 18, 0.94)",
    gradEnd: "rgba(15, 23, 42, 0.28)",
    accent: "#34d399",
  },
];

function pickDefaultSceneImage(plan: TripPlanResponse): string {
  const joined = plan.itinerary
    .map((d) => `${d.base_town} ${d.region_name} ${d.activities.map((a) => a.place_slug ?? "").join(" ")}`)
    .join(" ")
    .toLowerCase();
  for (const s of SCENES) {
    if (joined.includes(s.slug) || joined.includes(s.name.toLowerCase().split(" ")[0])) {
      return s.image;
    }
  }
  return SCENES[0].image;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export function TripPostcardModal({
  open,
  onClose,
  plan,
}: {
  open: boolean;
  onClose: () => void;
  plan: TripPlanResponse;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sceneImg, setSceneImg] = useState<string>(() => pickDefaultSceneImage(plan));
  const [themeId, setThemeId] = useState<PostcardTheme["id"]>("emerald");
  const [tagline, setTagline] = useState<string>(
    `Greetings from Sri Lanka · ${plan.days} unforgettable days`,
  );

  useEffect(() => {
    setSceneImg(pickDefaultSceneImage(plan));
    setTagline(`Greetings from Sri Lanka · ${plan.days} unforgettable days`);
  }, [plan]);

  const activeTheme = useMemo(
    () => THEMES.find((t) => t.id === themeId) ?? THEMES[0],
    [themeId],
  );

  const monthName = MONTHS.find((m) => m.value === plan.month)?.name ?? `Month ${plan.month}`;

  const routeChain = useMemo(() => {
    const towns: string[] = [plan.start_city];
    for (const d of plan.itinerary) {
      if (d.base_town && d.base_town.toLowerCase() !== towns[towns.length - 1]?.toLowerCase()) {
        towns.push(d.base_town);
      }
    }
    return towns.slice(0, 6).join("  •  ");
  }, [plan]);

  // Draw crisp 1600x1000 postcard onto HTML5 Canvas whenever options change
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.src = sceneImg;

    img.onload = () => {
      if (cancelled) return;
      const W = 1600;
      const H = 1000;
      canvas.width = W;
      canvas.height = H;

      // 1. Full-bleed cover crop of real Sri Lanka photography
      const scale = Math.max(W / img.width, H / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

      // 2. Editorial gradient wash for crisp foreground contrast
      const grad = ctx.createLinearGradient(0, H, W * 0.7, 0);
      grad.addColorStop(0, activeTheme.gradStart);
      grad.addColorStop(0.55, "rgba(6, 16, 11, 0.45)");
      grad.addColorStop(1, activeTheme.gradEnd);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // 3. Outer subtle luxury postcard border frame
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 24);
      ctx.stroke();

      // 4. Top-left brand eyebrow
      ctx.fillStyle = activeTheme.accent;
      ctx.font = "700 22px system-ui, -apple-system, sans-serif";
      ctx.fillText("TOUR SRI  ·  PEARL OF THE INDIAN OCEAN", 84, 108);

      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.font = "500 24px system-ui, sans-serif";
      ctx.fillText("ශ්‍රී ලංකාව", 84, 144);

      // 5. Top-right Vintage Air Mail Postage Stamp
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
      drawRoundedRect(ctx, W - 290, 74, 210, 178, 16);
      ctx.fill();
      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      drawRoundedRect(ctx, W - 280, 84, 190, 158, 12);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = activeTheme.accent;
      ctx.font = "700 18px monospace";
      ctx.textAlign = "center";
      ctx.fillText("AIR MAIL · LK", W - 185, 124);

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 44px Georgia, serif";
      ctx.fillText(`${plan.days}D`, W - 185, 178);

      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.font = "600 18px system-ui, sans-serif";
      ctx.fillText(monthName.toUpperCase(), W - 185, 216);
      ctx.restore();

      // 6. Main Editorial Trip Title + Souvenir Tagline (bottom-left)
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 64px Georgia, serif";
      const titleLines = wrapText(ctx, plan.title, 1060, 2);
      const baseTitleY = H - 295;
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, 84, baseTitleY + idx * 74);
      });

      const afterTitleY = baseTitleY + titleLines.length * 74 + 12;
      ctx.fillStyle = activeTheme.accent;
      ctx.font = "italic 30px Georgia, serif";
      ctx.fillText(tagline.slice(0, 68), 84, afterTitleY);

      // 7. Route Ribbon & Budget Footer Bar
      ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
      drawRoundedRect(ctx, 84, H - 152, W - 168, 76, 16);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.fillText(routeChain, 114, H - 106);

      ctx.textAlign = "right";
      ctx.fillStyle = activeTheme.accent;
      ctx.font = "700 24px monospace";
      const totalUsd = Math.round(plan.budget_breakdown.total_usd).toLocaleString();
      ctx.fillText(
        `$${totalUsd} USD  ·  ${plan.budget.toUpperCase()} TIER`,
        W - 114,
        H - 106,
      );
      ctx.textAlign = "left";
    };

    return () => {
      cancelled = true;
    };
  }, [open, sceneImg, activeTheme, tagline, plan, monthName, routeChain]);

  if (!open) return null;

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    const safeSlug = plan.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48);
    link.download = `tour-sri-postcard-${safeSlug || "itinerary"}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Sri Lanka Trip Postcard"
      className="no-print fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border bg-card p-6 text-card-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b pb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Visual Souvenir Studio
            </p>
            <h2 className="font-display text-2xl font-semibold">Sri Lanka Trip Postcard</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close postcard studio"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Live High-Res Canvas Preview */}
          <div className="overflow-hidden rounded-2xl border bg-black shadow-lg">
            <canvas ref={canvasRef} className="block aspect-[16/10] w-full" />
          </div>

          {/* Controls */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <ImageIcon className="h-3.5 w-3.5 text-primary" />
                Backdrop Scene
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SCENES.map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => setSceneImg(s.image)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      sceneImg === s.image
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-muted/50 text-foreground hover:bg-accent"
                    }`}
                  >
                    {s.name.replace(" Rock Fortress", "").replace(" National Park", "")}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Postcard Theme
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        themeId === t.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-muted/50 text-foreground hover:bg-accent"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="postcard-tagline"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Custom Souvenir Tagline
                </label>
                <input
                  id="postcard-tagline"
                  type="text"
                  maxLength={68}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="button" variant="gold" onClick={handleDownload}>
              <Download className="h-4 w-4" />
              Download Postcard (1600×1000 PNG)
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
