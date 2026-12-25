"use client";
// /lens — Sprint B: AI Photo Lens (Gemini Multimodal Vision + Tour Sri PostgreSQL Grounding).
// Upload or snap any Sri Lanka photo (landmark, food dish, Sinhala/Tamil signboard, or wildlife)
// to get instant identification, cultural context, OCR translation, and verified DB entry fees/spice levels.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  ImagePlus,
  Landmark,
  Languages,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquareText,
  PawPrint,
  ScanSearch,
  Sparkles,
  Ticket,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { PageHero } from "@/components/page-hero";
import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  analyzeLensPhoto,
  ApiError,
  getLensStatus,
  type LensAnalysisOut,
  type LensMode,
  type LensStatusOut,
} from "@/lib/api/client";

const LENS_MODES: {
  id: LensMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "auto", label: "Auto-Detect", hint: "Any Sri Lanka photo", icon: ScanSearch },
  { id: "landmark", label: "Landmark", hint: "Temples, forts, views", icon: Landmark },
  { id: "food", label: "Food & Dish", hint: "Curries, kottu, snacks", icon: UtensilsCrossed },
  { id: "signboard", label: "Sign / Menu OCR", hint: "Sinhala & Tamil text", icon: Languages },
  { id: "wildlife", label: "Wildlife", hint: "Leopards, birds, whales", icon: PawPrint },
];

const SAMPLE_PHOTOS = [
  { label: "Sigiriya Sunrise", path: "/scenes/sigiriya.jpg", mode: "landmark" as LensMode },
  { label: "Temple of the Tooth", path: "/scenes/temple-of-the-tooth.jpg", mode: "landmark" as LensMode },
  { label: "Nine Arch Bridge", path: "/scenes/nine-arch-bridge.jpg", mode: "landmark" as LensMode },
  { label: "Yala Leopard", path: "/scenes/yala.jpg", mode: "wildlife" as LensMode },
];

const CATEGORY_LABELS: Record<string, string> = {
  landmark: "Landmark & Heritage",
  food: "Sri Lankan Cuisine",
  signboard: "Signboard / Menu OCR",
  wildlife: "Wildlife & Safari",
  culture: "Culture & Tradition",
  nature: "Nature & Landscape",
  other: "General Identification",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PhotoLensPage() {
  const { success: toastSuccess, error: toastError } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<LensStatusOut | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<LensMode>("auto");
  const [question, setQuestion] = useState("");
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<LensAnalysisOut | null>(null);

  useEffect(() => {
    getLensStatus().then(setStatus).catch(() => {});
  }, []);

  // Revoke object URL when preview changes or unmounts to prevent memory leaks.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleSelectFile(file: File | null) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toastError("Unsupported file type", "Please choose a JPEG, PNG, or WebP photo.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toastError("File too large", "Maximum photo size is 8 MB.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setResult(null);
  }

  function clearPhoto() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function runAnalysis(fileToAnalyze: File, chosenMode: LensMode) {
    setAnalyzing(true);
    try {
      const data = await analyzeLensPhoto({
        file: fileToAnalyze,
        mode: chosenMode,
        question,
      });
      setResult(data);
      toastSuccess(
        data.matched_place || data.matched_food
          ? "Matched in Tour Sri database!"
          : "Photo analyzed!",
        `Identified: ${data.title}`,
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not analyze photo.";
      toastError("AI Photo Lens error", msg);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      toastError("No photo selected", "Upload a photo or click one of the sample Sri Lanka photos.");
      return;
    }
    await runAnalysis(selectedFile, mode);
  }

  async function handleTrySample(sample: (typeof SAMPLE_PHOTOS)[number]) {
    try {
      const res = await fetch(sample.path);
      const blob = await res.blob();
      const file = new File([blob], sample.path.split("/").pop() ?? "sample.jpg", {
        type: blob.type || "image/jpeg",
      });
      handleSelectFile(file);
      setMode(sample.mode);
      await runAnalysis(file, sample.mode);
    } catch {
      toastError("Sample failed", "Could not load sample image.");
    }
  }

  return (
    <div>
      <PageHero
        eyebrow="Gemini Multimodal Vision"
        sinhalaTag="AI ඡායාරූප හඳුනාගැනීම"
        title="Sri Lanka AI Photo Lens"
        subtitle="Upload or snap any Sri Lankan temple, mountain view, local food dish, wildlife encounter, or Sinhala/Tamil signboard — Vision AI identifies it and links verified entry fees & guides."
        backgroundImage="/scenes/yala.jpg"
        stats={[
          "Landmark & Temple ID",
          "Food & Spice Recognition",
          "Sinhala / Tamil Sign OCR",
          status ? `Model: ${status.model}` : "Gemini Vision",
        ]}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* LEFT STUDIO PANEL: Upload, Mode & Controls */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-xl">
                <Camera className="h-5 w-5 text-primary" />
                Upload or Snap a Photo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Drag & Drop / Camera Upload Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  className={`relative overflow-hidden rounded-2xl border-2 border-dashed transition-all ${
                    dragging
                      ? "border-primary bg-accent/60"
                      : previewUrl
                        ? "border-primary/40 bg-muted/30"
                        : "border-border bg-muted/30 hover:border-primary/50 hover:bg-accent/25"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                    id="lens-file-input"
                  />

                  {previewUrl && selectedFile ? (
                    <div className="relative">
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/90">
                        <img
                          src={previewUrl}
                          alt="Selected preview"
                          className="h-full w-full object-contain"
                        />
                        {analyzing && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-white backdrop-blur-[2px]">
                            <Loader2 className="h-8 w-8 animate-spin text-amber-300" />
                            <span className="text-xs font-semibold uppercase tracking-[0.2em]">
                              Scanning with Gemini Vision…
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t bg-card px-3.5 py-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {selectedFile.name}{" "}
                          <span className="text-muted-foreground">
                            ({formatFileSize(selectedFile.size)})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={clearPhoto}
                          disabled={analyzing}
                          aria-label="Remove photo"
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" />
                          Clear
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label
                      htmlFor="lens-file-input"
                      className="flex cursor-pointer flex-col items-center justify-center gap-3 px-6 py-11 text-center"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <ImagePlus className="h-6 w-6" />
                      </span>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">
                          Drop a photo here, click to browse, or use camera
                        </p>
                        <p className="text-xs text-muted-foreground">
                          JPEG, PNG, or WebP · up to {status?.max_file_mb ?? 8} MB
                        </p>
                      </div>
                    </label>
                  )}
                </div>

                {/* Focus Mode Selector */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Analysis Mode
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                    {LENS_MODES.map((m) => {
                      const Icon = m.icon;
                      const active = mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMode(m.id)}
                          className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition-all ${
                            active
                              ? "border-primary bg-accent/60 ring-1 ring-primary"
                              : "bg-background/70 hover:border-primary/40"
                          }`}
                        >
                          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-foreground">
                              {m.label}
                            </span>
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {m.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Custom Question */}
                <div className="space-y-1.5">
                  <label htmlFor="lens-question" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Optional question
                  </label>
                  <input
                    id="lens-question"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="e.g. What does this Sinhala sign say? / How spicy is this?"
                    className="min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <Button
                  type="submit"
                  variant="gold"
                  size="lg"
                  disabled={analyzing || !selectedFile}
                  className="w-full rounded-xl"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing photo…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Scan with AI Photo Lens
                    </>
                  )}
                </Button>

                {/* Instant 1-Click Demo Samples */}
                <div className="space-y-2 border-t pt-4">
                  <p className="text-xs font-medium text-muted-foreground">
                    No photo handy? Try one of our Sri Lanka samples:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_PHOTOS.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        disabled={analyzing}
                        onClick={() => handleTrySample(sample)}
                        className="rounded-full border bg-muted/50 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent disabled:opacity-50"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* RIGHT PANEL: Recognition Results & Grounded DB Match */}
          <div className="space-y-5 lg:col-span-7">
            {!result && !analyzing && (
              <Card className="border-dashed">
                <CardContent className="space-y-6 p-8 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <ScanSearch className="h-7 w-7" />
                  </span>
                  <div className="space-y-2">
                    <h2 className="font-display text-2xl font-semibold">
                      Point, upload &amp; discover Sri Lanka
                    </h2>
                    <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
                      Our multimodal Vision AI analyzes your photo and cross-checks it against Tour
                      Sri&apos;s verified PostgreSQL database for real ticket fees, spice levels and
                      etiquette.
                    </p>
                  </div>

                  <div className="grid gap-3 text-left text-xs sm:grid-cols-2">
                    <div className="rounded-xl border bg-muted/35 p-3.5">
                      <p className="font-semibold text-primary">1. Landmarks &amp; Temples</p>
                      <p className="mt-1 text-muted-foreground">
                        Recognizes forts, bridges, beaches &amp; ruins and links verified USD/LKR
                        entry fees.
                      </p>
                    </div>
                    <div className="rounded-xl border bg-muted/35 p-3.5">
                      <p className="font-semibold text-primary">2. Sri Lankan Dishes</p>
                      <p className="mt-1 text-muted-foreground">
                        Identifies Kottu, Hoppers, Lamprais &amp; curries with honest 1–5 spice
                        ratings.
                      </p>
                    </div>
                    <div className="rounded-xl border bg-muted/35 p-3.5">
                      <p className="font-semibold text-primary">3. Sinhala &amp; Tamil OCR</p>
                      <p className="mt-1 text-muted-foreground">
                        Reads temple rules, bus destination boards and local menus into plain
                        English.
                      </p>
                    </div>
                    <div className="rounded-xl border bg-muted/35 p-3.5">
                      <p className="font-semibold text-primary">4. Wildlife &amp; Nature</p>
                      <p className="mt-1 text-muted-foreground">
                        Identifies Sri Lankan leopards, elephants, birds and ethical viewing tips.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {analyzing && (
              <Card className="border-primary/30 bg-accent/25">
                <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                  <Sparkles className="h-8 w-8 animate-pulse text-primary" />
                  <p className="font-display text-xl font-semibold">
                    Analyzing your photo with Gemini Vision…
                  </p>
                  <p className="max-w-md text-xs text-muted-foreground">
                    Identifying visual landmarks, dishes or Sinhala/Tamil script and cross-checking
                    our verified Sri Lanka database.
                  </p>
                </CardContent>
              </Card>
            )}

            {result && !analyzing && (
              <div className="space-y-5">
                {/* Main Identification Card */}
                <Card className="overflow-hidden border-primary/25 shadow-md">
                  <CardHeader className="border-b bg-accent/30 pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{CATEGORY_LABELS[result.category] ?? result.category}</Badge>
                      <Badge variant="outline" className="capitalize">
                        {result.confidence} confidence
                      </Badge>
                      {(result.matched_place || result.matched_food) && (
                        <Badge variant="gold">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified in Tour Sri DB
                        </Badge>
                      )}
                      {!result.is_sri_lanka_related && (
                        <Badge variant="outline">Outside Sri Lanka</Badge>
                      )}
                    </div>

                    <div className="pt-2">
                      <CardTitle className="text-2xl sm:text-3xl">{result.title}</CardTitle>
                      {result.sinhala_name && (
                        <p className="mt-1 text-base font-medium tracking-normal text-primary">
                          {result.sinhala_name}
                        </p>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-5 p-6">
                    <p className="text-sm leading-relaxed text-foreground/90 sm:text-base">
                      {result.summary}
                    </p>

                    {/* Signboard / Menu OCR Translation Box */}
                    {result.translated_text && (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm">
                        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          <Languages className="h-4 w-4" />
                          Signboard / Script Translation
                        </p>
                        <p className="whitespace-pre-line font-medium tracking-normal text-foreground">
                          {result.translated_text}
                        </p>
                      </div>
                    )}

                    {/* Cultural / Ecological Context */}
                    <div className="rounded-xl border bg-muted/40 p-4 text-sm">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">
                        Cultural &amp; Local Context
                      </p>
                      <p className="leading-relaxed text-muted-foreground">
                        {result.cultural_context}
                      </p>
                    </div>

                    {/* Practical Tips */}
                    {result.practical_tips.length > 0 && (
                      <div className="space-y-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                          <Lightbulb className="h-4 w-4 text-amber-500" />
                          Practical Traveller Tips
                        </p>
                        <ul className="space-y-2 text-sm">
                          {result.practical_tips.map((tip) => (
                            <li key={tip} className="flex items-start gap-2.5">
                              <span
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                                aria-hidden="true"
                              />
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Grounded Verified Place Match Card (from PostgreSQL!) */}
                {result.matched_place && (
                  <Card className="overflow-hidden border-amber-500/35 bg-accent/25">
                    <CardHeader className="pb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                        Matched Tour Sri Destination Guide
                      </p>
                      <CardTitle className="flex items-center justify-between gap-2 text-xl">
                        <span>{result.matched_place.name}</span>
                        <Badge variant="secondary">
                          <MapPin className="h-3 w-3" />
                          {result.matched_place.region_name}
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid gap-3 text-xs sm:grid-cols-3">
                        <div className="rounded-xl border bg-card p-3">
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Ticket className="h-3.5 w-3.5 text-primary" /> Entry Fee
                          </span>
                          <p className="mt-1 font-semibold text-foreground">
                            {result.matched_place.entry_fee_foreign_usd != null
                              ? result.matched_place.entry_fee_foreign_usd === 0
                                ? "Free"
                                : `$${result.matched_place.entry_fee_foreign_usd} USD`
                              : "Check locally"}
                          </p>
                          {result.matched_place.entry_fee_local_lkr != null && (
                            <p className="text-[11px] text-muted-foreground">
                              Local: LKR {result.matched_place.entry_fee_local_lkr.toLocaleString()}
                            </p>
                          )}
                        </div>
                        <div className="rounded-xl border bg-card p-3">
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5 text-primary" /> Best Time
                          </span>
                          <p className="mt-1 font-semibold text-foreground">
                            {result.matched_place.best_time_to_visit}
                          </p>
                        </div>
                        <div className="rounded-xl border bg-card p-3">
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Clock className="h-3.5 w-3.5 text-primary" /> Duration
                          </span>
                          <p className="mt-1 font-semibold text-foreground">
                            {result.matched_place.recommended_duration_hours
                              ? `~${result.matched_place.recommended_duration_hours} hours`
                              : "Flexible"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm">
                          <Link href={result.matched_place.url}>
                            Open Full Destination Guide
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href="/plan">
                            <Compass className="h-3.5 w-3.5" />
                            Plan a Trip Here
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Grounded Verified Food Match Card (from PostgreSQL!) */}
                {result.matched_food && (
                  <Card className="overflow-hidden border-amber-500/35 bg-accent/25">
                    <CardHeader className="pb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                        Matched Tour Sri Food Guide
                      </p>
                      <CardTitle className="text-xl">{result.matched_food.name}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Flame
                              key={n}
                              className={`h-4 w-4 ${
                                n <= result.matched_food!.spice_level
                                  ? "fill-amber-500 text-orange-600 dark:text-amber-400"
                                  : "text-muted-foreground/25"
                              }`}
                            />
                          ))}
                        </span>
                        <Badge variant="gold">
                          Spice Level {result.matched_food.spice_level} / 5
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground">Where to try:</strong>{" "}
                        {result.matched_food.where_to_try}
                      </p>
                      <Button asChild size="sm">
                        <Link href={result.matched_food.url}>
                          Explore Full Food Guide
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                )}

                {/* Follow-up AI Studio Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 text-xs">
                  <span className="text-muted-foreground">
                    Analyzed via <code className="rounded bg-muted px-1.5 py-0.5">{result.model}</code>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href="/chat">
                        <MessageSquareText className="h-3.5 w-3.5" />
                        Ask AI Concierge more
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="gold">
                      <Link href="/plan">
                        <Sparkles className="h-3.5 w-3.5" />
                        Plan a Trip
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
