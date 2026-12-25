// Home page (Server Component): cinematic scroll-story hero + monsoon-aware "Best Right Now",
// categories, featured destinations, AI Studio showcase, and final CTA band.
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Building2,
  Camera,
  Compass,
  Landmark,
  Map as MapIcon,
  MessageSquareText,
  Mountain,
  PawPrint,
  Sparkles,
  Sun,
  Trees,
  Waves,
} from "lucide-react";

import { CinematicJourney } from "@/components/cinematic-journey";
import { PlaceCard } from "@/components/place-card";
import { Reveal } from "@/components/reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  getCategories,
  getPlaces,
  getRegions,
  type CategoryOut,
  type PlaceSummary,
  type RegionOut,
} from "@/lib/api/client";
import { MONTHS } from "@/lib/constants";

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  waves: Waves,
  landmark: Landmark,
  "paw-print": PawPrint,
  mountain: Mountain,
  trees: Trees,
  "building-2": Building2,
};

function getCurrentMonsoonSummary(month: number): string {
  if (month >= 5 && month <= 9) {
    return "South-West ('Yala') monsoon active — the East Coast, Jaffna and Cultural Triangle enjoy the clearest skies and calmest seas.";
  }
  if (month === 10 || month === 11) {
    return "Inter-monsoon transition — brief tropical showers can appear island-wide, with sunny, crisp mornings across most regions.";
  }
  return "Peak dry season for the South Coast, West Coast and Hill Country — ideal for beaches, whale watching and misty mountain hikes.";
}

const AGENT_PIPELINE = [
  "Route Scout",
  "Weather Guard",
  "Itinerary Architect",
  "Budget Critic",
];

const SAMPLE_CHAT_QUESTIONS = [
  "What is the temple dress code and Poya day rule?",
  "Can I visit Sigiriya with kids and how much is the ticket?",
  "Best way to travel from Kandy to Ella by train?",
];

export default async function HomePage() {
  const currentMonth = new Date().getMonth() + 1;
  const currentMonthName = MONTHS.find((m) => m.value === currentMonth)?.name ?? "This Month";

  let categories: CategoryOut[] = [];
  let featuredPlaces: PlaceSummary[] = [];
  let bestRegions: RegionOut[] = [];
  let seasonPlaces: PlaceSummary[] = [];

  try {
    const [cats, placesRes, regions, monthPlacesRes] = await Promise.all([
      getCategories(),
      getPlaces({ limit: 6 }),
      getRegions(),
      getPlaces({ month: currentMonth, limit: 4 }),
    ]);
    categories = cats;
    featuredPlaces = placesRes.items;
    bestRegions = regions.filter((r) => r.best_months.includes(currentMonth));
    seasonPlaces = monthPlacesRes.items;
  } catch {
    // If the backend is unavailable or unseeded, sections degrade gracefully.
  }

  return (
    <div className="-mt-16">
      <CinematicJourney />

      <div className="mx-auto max-w-6xl space-y-24 px-4 py-20 sm:px-6">
        {/* 1. Best in Sri Lanka right now */}
        <Reveal>
          <section aria-labelledby="season-now-heading" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  <Sun className="h-3.5 w-3.5" />
                  Live Monsoon Guide · {currentMonthName}
                </p>
                <h2
                  id="season-now-heading"
                  className="font-display text-3xl font-semibold tracking-tight sm:text-4xl"
                >
                  Best in Sri Lanka right now
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {getCurrentMonsoonSummary(currentMonth)}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/destinations?month=${currentMonth}`}>
                  See all {currentMonthName} picks
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>

            {bestRegions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {bestRegions.map((region) => (
                  <Link
                    key={region.slug}
                    href={`/destinations?region=${region.slug}&month=${currentMonth}`}
                  >
                    <Badge
                      variant="secondary"
                      className="cursor-pointer px-3 py-1.5 text-xs transition-colors hover:bg-primary hover:text-primary-foreground"
                    >
                      {region.name}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}

            {seasonPlaces.length > 0 && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {seasonPlaces.map((place) => (
                  <PlaceCard key={place.slug} place={place} />
                ))}
              </div>
            )}
          </section>
        </Reveal>

        {/* 2. Browse by interest */}
        {categories.length > 0 && (
          <Reveal>
            <section aria-labelledby="categories-heading" className="space-y-6">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  Curated Themes
                </p>
                <h2
                  id="categories-heading"
                  className="font-display text-3xl font-semibold tracking-tight sm:text-4xl"
                >
                  Browse by interest
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {categories.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.icon] ?? Compass;
                  return (
                    <Link
                      key={cat.slug}
                      href={`/destinations?category=${cat.slug}`}
                      className="group"
                    >
                      <Card className="h-full rounded-2xl border-border/80 transition-all duration-300 group-hover:-translate-y-1 group-hover:border-primary/50 group-hover:bg-accent/50 group-hover:shadow-md">
                        <CardContent className="flex flex-col items-center gap-3.5 p-6 text-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
                            <Icon className="h-6 w-6" />
                          </span>
                          <span className="text-sm font-semibold">{cat.name}</span>
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>
          </Reveal>
        )}

        {/* 3. Featured destinations */}
        <Reveal>
          <section aria-labelledby="featured-heading" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  Verified Travel Guides
                </p>
                <h2
                  id="featured-heading"
                  className="font-display text-3xl font-semibold tracking-tight sm:text-4xl"
                >
                  Featured destinations
                </h2>
                <p className="text-sm text-muted-foreground sm:text-base">
                  Accurate entry fees, best visiting times, live weather and local advice.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/destinations">
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>

            {featuredPlaces.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {featuredPlaces.map((place) => (
                  <PlaceCard key={place.slug} place={place} />
                ))}
              </div>
            ) : (
              <Card className="rounded-2xl">
                <CardContent className="p-6 text-sm text-muted-foreground">
                  No places loaded yet. Run{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5">
                    docker compose exec backend alembic upgrade head
                  </code>{" "}
                  and{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5">
                    docker compose exec backend python scripts/seed.py
                  </code>{" "}
                  to populate the database.
                </CardContent>
              </Card>
            )}
          </section>
        </Reveal>

        {/* 4. AI Studio Showcase (Dark Emerald Band) */}
        <Reveal>
          <section
            aria-labelledby="ai-studio-heading"
            className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f291c] via-[#15422d] to-[#0d2219] p-8 text-white shadow-xl sm:p-12"
          >
            <div className="mb-10 max-w-2xl space-y-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Tour Sri AI Studio
              </p>
              <h2
                id="ai-studio-heading"
                className="font-display text-3xl font-semibold tracking-tight sm:text-4xl"
              >
                Plan smarter with verified local intelligence
              </h2>
              <p className="text-sm leading-relaxed text-emerald-100/80 sm:text-base">
                Every route, ticket fee, monsoon note and answer is grounded in our PostgreSQL
                knowledge base and live weather data.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Card 1: 4-Agent Trip Planner */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
                      <Bot className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-xl font-semibold">4-Agent Trip Planner</h3>
                      <p className="text-xs text-emerald-200/80">LangGraph Multi-Agent Pipeline</p>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-emerald-50/85">
                    Four collaborating agents research routes, check live Open-Meteo weather, build
                    day-by-day schedules with stays, and audit deterministic USD/LKR budgets.
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {AGENT_PIPELINE.map((agent, idx) => (
                      <div key={agent} className="flex items-center gap-1.5">
                        <span className="rounded-full border border-emerald-300/30 bg-emerald-950/50 px-3 py-1 text-xs font-medium text-emerald-100">
                          {agent}
                        </span>
                        {idx < AGENT_PIPELINE.length - 1 && (
                          <span className="text-xs text-emerald-300/70" aria-hidden="true">
                            →
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <Button
                    asChild
                    size="sm"
                    className="rounded-full bg-white text-[#123322] hover:bg-emerald-50"
                  >
                    <Link href="/plan">
                      Open Trip Planner
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Card 2: AI Concierge (RAG) */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                      <MessageSquareText className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-xl font-semibold">AI Concierge (RAG)</h3>
                      <p className="text-xs text-emerald-200/80">
                        pgvector + Pinecone Hybrid Search
                      </p>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-emerald-50/85">
                    Ask anything about etiquette, trains, visas or food — streamed answers cite
                    exact Tour Sri guides with web fallback when needed.
                  </p>
                  <ul className="space-y-2">
                    {SAMPLE_CHAT_QUESTIONS.map((q) => (
                      <li key={q}>
                        <Link
                          href="/chat"
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3.5 py-2 text-xs text-emerald-50/90 transition-colors hover:border-white/30 hover:bg-black/35"
                        >
                          <span className="truncate">&ldquo;{q}&rdquo;</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-emerald-300" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="rounded-full border-white/40 bg-transparent text-white hover:bg-white hover:text-[#123322]"
                  >
                    <Link href="/chat">
                      Ask AI Concierge
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Card 3: AI Photo Lens (Multimodal Vision) */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/20 text-sky-300">
                      <Camera className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-xl font-semibold">AI Photo Lens</h3>
                      <p className="text-xs text-emerald-200/80">
                        Gemini Multimodal Vision + OCR
                      </p>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-emerald-50/85">
                    Upload a photo of a temple, local curry, wildlife encounter, or Sinhala
                    signboard — get instant identification, translation and verified DB fees.
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-emerald-100">
                      Landmark ID
                    </span>
                    <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-emerald-100">
                      Food &amp; Spice
                    </span>
                    <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-emerald-100">
                      Sinhala / Tamil OCR
                    </span>
                  </div>
                </div>

                <div>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="rounded-full border-white/40 bg-transparent text-white hover:bg-white hover:text-[#123322]"
                  >
                    <Link href="/lens">
                      Open Photo Lens
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </Reveal>

        {/* 5. Final CTA Band */}
        <Reveal>
          <section className="rounded-3xl border bg-accent/40 px-6 py-12 text-center sm:px-10 sm:py-16">
            <div className="mx-auto max-w-2xl space-y-4">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-primary sm:text-4xl">
                Ready to design your Sri Lanka story?
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Browse the island on our interactive map or let four collaborating AI agents craft
                a realistic day-by-day plan tailored to your month and budget.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button asChild size="lg" className="rounded-full px-6">
                  <Link href="/plan">
                    <Sparkles className="h-4 w-4" />
                    Plan with AI
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="rounded-full px-6">
                  <Link href="/map">
                    <MapIcon className="h-4 w-4" />
                    Explore the Map
                  </Link>
                </Button>
              </div>
            </div>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
