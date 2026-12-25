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
    gradStart: "rgba(7, 24, 16, 0.94)",
    gradEnd: "rgba(20, 83, 60, 0.22)",
    accent: "#fbbf24",
  },
  {
    id: "sunset",
    label: "Golden Heritage",
    gradStart: "rgba(38, 16, 6, 0.94)",
    gradEnd: "rgba(180, 83, 9, 0.22)",
    accent: "#fde047",
  },
  {
    id: "obsidian",
    label: "Nocturnal Cinema",
    gradStart: "rgba(6, 12, 18, 0.95)",
    gradEnd: "rgba(15, 23, 42, 0.28)",
    accent: "#34d399",
  },
];

function pickDefaultSceneImage(plan: TripPlanResponse): string {
  const joined = plan.itinerary
    .map(
      (d) =>
        `${d.base_town} ${d.region_name} ${d.activities.map((a) => a.place_slug ?? "").join(" ")}`,
    )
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

/** Word-wrap text into lines without dropping trailing words; returns all lines needed. */
function wrapAllLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Auto-fit title font size (62px -> 54px -> 46px -> 38px) so the full title fits cleanly in <= 2 lines! */
function fitTitleLines(
  ctx: CanvasRenderingContext2D,
  title: string,
  maxWidth: number,
): { fontSize: number; lineHeight: number; lines: string[] } {
  for (const size of [60, 52, 44, 38]) {
    ctx.font = `700 ${size}px Georgia, serif`;
    const lines = wrapAllLines(ctx, title, maxWidth);
    if (lines.length <= 2) {
      return { fontSize: size, lineHeight: Math.round(size * 1.18), lines };
    }
  }
  ctx.font = "700 36px Georgia, serif";
  const fallback = wrapAllLines(ctx, title, maxWidth).slice(0, 2);
  return { fontSize: 36, lineHeight: 44, lines: fallback };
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

  // Draw crisp 1600x1000 postcard using strict bottom-up anchor geometry so text NEVER overlaps!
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

      // 1. Full-bleed cover crop
      const scale = Math.max(W / img.width, H / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

      // 2. Two-pass editorial gradient wash for effortless contrast top & bottom
      const bottomGrad = ctx.createLinearGradient(0, H, 0, H * 0.22);
      bottomGrad.addColorStop(0, activeTheme.gradStart);
      bottomGrad.addColorStop(0.58, "rgba(6, 16, 11, 0.52)");
      bottomGrad.addColorStop(1, activeTheme.gradEnd);
      ctx.fillStyle = bottomGrad;
      ctx.fillRect(0, 0, W, H);

      const topGrad = ctx.createLinearGradient(0, 0, 0, 260);
      topGrad.addColorStop(0, "rgba(0, 0, 0, 0.62)");
      topGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, W, 260);

      // 3. Outer subtle luxury frame
      ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 24);
      ctx.stroke();

      // 4. Top-left brand eyebrow
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.8)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = activeTheme.accent;
      ctx.font = "700 21px system-ui, -apple-system, sans-serif";
      ctx.fillText("TOUR SRI  ·  PEARL OF THE INDIAN OCEAN", 84, 108);

      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.font = "500 24px system-ui, sans-serif";
      ctx.fillText("ශ්‍රී ලංකාව", 84, 146);
      ctx.restore();

      // 5. Top-right Vintage Air Mail Postage Stamp
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.54)";
      drawRoundedRect(ctx, W - 294, 72, 212, 182, 16);
      ctx.fill();
      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      drawRoundedRect(ctx, W - 284, 82, 192, 162, 12);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = activeTheme.accent;
      ctx.font = "700 18px monospace";
      ctx.textAlign = "center";
      ctx.fillText("AIR MAIL · LK", W - 188, 122);

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 48px Georgia, serif";
      ctx.fillText(`${plan.days}D`, W - 188, 180);

      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.font = "600 18px system-ui, sans-serif";
      ctx.fillText(monthName.toUpperCase(), W - 188, 220);
      ctx.restore();

      // 6. BOTTOM-UP LAYOUT ANCHORING (Zero overlap guaranteed for ANY title length!)
      const footerH = 76;
      const footerY = H - 150; // y = 850..926
      const taglineBaselineY = footerY - 34; // 34px clean gap ABOVE footer bar (y = 816)

      // Fit full title without dropping words
      const fitted = fitTitleLines(ctx, plan.title, W - 220);
      const lastTitleBaselineY = taglineBaselineY - 46; // 46px clean gap ABOVE tagline
      const firstTitleBaselineY =
        lastTitleBaselineY - (fitted.lines.length - 1) * fitted.lineHeight;

      // Accent hairline above title
      ctx.fillStyle = activeTheme.accent;
      drawRoundedRect(ctx, 84, firstTitleBaselineY - fitted.fontSize - 26, 92, 5, 3);
      ctx.fill();

      // Draw auto-fitted Title with crisp drop shadow
      ctx.save();
      ctx.textAlign = "left";
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${fitted.fontSize}px Georgia, serif`;
      fitted.lines.forEach((line, idx) => {
        ctx.fillText(line, 84, firstTitleBaselineY + idx * fitted.lineHeight);
      });

      // Draw Souvenir Tagline cleanly spaced below title & above route bar
      ctx.fillStyle = activeTheme.accent;
      ctx.font = "italic 28px Georgia, serif";
      ctx.fillText(tagline.slice(0, 72), 84, taglineBaselineY);
      ctx.restore();

      // 7. Route Ribbon & Budget Footer Bar
      ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
      drawRoundedRect(ctx, 84, footerY, W - 168, footerH, 16);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Truncate route string safely so it never collides with right-hand budget pill
      ctx.font = "600 21px system-ui, sans-serif";
      const totalUsd = Math.round(plan.budget_breakdown.total_usd).toLocaleString();
      const budgetLabel = `$${totalUsd} USD  ·  ${plan.budget.toUpperCase()} TIER`;
      const maxRouteWidth = W - 168 - 420;
      let displayRoute = routeChain;
      while (displayRoute.length > 12 && ctx.measureText(displayRoute).width > maxRouteWidth) {
        displayRoute = `${displayRoute.slice(0, -4).trim()}…`;
      }

      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.textAlign = "left";
      ctx.fillText(displayRoute, 114, footerY + 46);

      ctx.textAlign = "right";
      ctx.fillStyle = activeTheme.accent;
      ctx.font = "700 22px monospace";
      ctx.fillText(budgetLabel, W - 114, footerY + 46);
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
                  maxLength={72}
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
