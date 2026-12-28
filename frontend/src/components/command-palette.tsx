"use client";
// Universal Command Palette (Ctrl+K / Cmd+K or "/") powered by native <dialog>.
// Searches live Sri Lanka destinations via FastAPI (debounced) + quick page shortcuts.

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  Compass,
  Heart,
  Landmark,
  Languages,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
  TrainFront,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { getPlaces, type PlaceSummary } from "@/lib/api/client";

type PalettePage = {
  href: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
};

const QUICK_PAGES: PalettePage[] = [
  { href: "/destinations", label: "Destinations", description: "Browse all places & filters", icon: Compass },
  { href: "/map", label: "Interactive Map", description: "Explore Sri Lanka on OpenStreetMap", icon: MapIcon },
  { href: "/getting-around", label: "Getting Around", description: "Trains, buses, tuk-tuks & drivers", icon: TrainFront },
  { href: "/culture", label: "Culture & Etiquette", description: "Temple dress code, Poya days & tips", icon: Landmark },
  { href: "/essentials", label: "Travel Essentials", description: "ETA visa, money, SIMs & safety", icon: ShieldCheck },
  { href: "/food", label: "Food Guide", description: "Rice & curry, kottu, hoppers & more", icon: UtensilsCrossed },
  { href: "/plan", label: "Plan a Trip (AI)", description: "4-agent LangGraph trip planner", icon: Sparkles },
  { href: "/chat", label: "Ask AI Concierge", description: "RAG chat grounded in verified guides", icon: MessageSquareText },
  { href: "/lens", label: "AI Photo Lens", description: "Identify landmarks, foods & Sinhala signs from photos", icon: Camera },
  { href: "/toolkit", label: "Smart Toolkit & Translator", description: "Live EN↔SI/TA speech, currency, tuk-tuk meter & Poya calendar", icon: Languages },
  { href: "/my-trips", label: "My Trips", description: "Saved places & AI itineraries", icon: Heart },
];

type ResultItem =
  | { kind: "place"; id: string; href: string; label: string; sublabel: string }
  | { kind: "page"; id: string; href: string; label: string; sublabel: string; icon: PalettePage["icon"] };

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  // Sync React `open` state with the native <dialog> element.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Global keyboard shortcuts: Ctrl/Cmd+K toggles, "/" opens when not typing in a field.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
        return;
      }

      if (e.key === "/" && !open) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditing =
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          target?.isContentEditable;
        if (!isEditing) {
          e.preventDefault();
          onOpenChange(true);
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  // Debounced live search against GET /api/v1/places?q=...
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const seq = ++requestSeqRef.current;

    if (!trimmed) {
      setPlaces([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = window.setTimeout(() => {
      getPlaces({ q: trimmed, limit: 6 })
        .then((res) => {
          if (requestSeqRef.current !== seq) return; // ignore stale response
          setPlaces(res.items);
          setActiveIndex(0);
        })
        .catch(() => {
          if (requestSeqRef.current !== seq) return;
          setPlaces([]);
        })
        .finally(() => {
          if (requestSeqRef.current === seq) setLoading(false);
        });
    }, 200);

    return () => window.clearTimeout(timer);
  }, [query, open]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUICK_PAGES;
    return QUICK_PAGES.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.href.toLowerCase().includes(q),
    );
  }, [query]);

  const flatItems: ResultItem[] = useMemo(() => {
    const placeItems: ResultItem[] = places.map((p) => ({
      kind: "place",
      id: `place-${p.slug}`,
      href: `/destinations/${p.slug}`,
      label: p.name,
      sublabel: p.region.name,
    }));
    const pageItems: ResultItem[] = filteredPages.map((p) => ({
      kind: "page",
      id: `page-${p.href}`,
      href: p.href,
      label: p.label,
      sublabel: p.description,
      icon: p.icon,
    }));
    return [...placeItems, ...pageItems];
  }, [places, filteredPages]);

  const navigateTo = useCallback(
    (href: string) => {
      onOpenChange(false);
      setQuery("");
      router.push(href);
    },
    [onOpenChange, router],
  );

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (flatItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = flatItems[activeIndex];
      if (target) navigateTo(target.href);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search destinations and pages"
      onClose={() => onOpenChange(false)}
      onClick={(e) => {
        // Close when clicking the native dialog backdrop outside the panel.
        if (e.target === dialogRef.current) onOpenChange(false);
      }}
      className="fixed inset-0 z-[80] m-auto w-[calc(100vw-2rem)] max-w-xl overflow-hidden rounded-2xl border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/45 backdrop:backdrop-blur-sm"
    >
      {/* Search Header */}
      <div className="flex items-center gap-3 border-b px-4 py-3.5">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="Search places, beaches, temples, or pages…"
          aria-autocomplete="list"
          aria-controls="command-palette-list"
          aria-activedescendant={flatItems[activeIndex]?.id}
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />}
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Close search"
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Results List */}
      <div
        id="command-palette-list"
        role="listbox"
        aria-label="Search results"
        className="max-h-[60vh] overflow-y-auto p-2"
      >
        {flatItems.length === 0 && !loading && (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            No matching places or pages found for &ldquo;{query.trim()}&rdquo;.
          </div>
        )}

        {places.length > 0 && (
          <div className="mb-2">
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Places
            </p>
            {places.map((place, idx) => {
              const active = activeIndex === idx;
              return (
                <button
                  key={place.slug}
                  id={`place-${place.slug}`}
                  role="option"
                  aria-selected={active}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => navigateTo(`/destinations/${place.slug}`)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                    active ? "bg-accent text-foreground" : "hover:bg-muted/70"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{place.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{place.region.name}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        )}

        {filteredPages.length > 0 && (
          <div>
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Pages
            </p>
            {filteredPages.map((page, pIdx) => {
              const itemIndex = places.length + pIdx;
              const active = activeIndex === itemIndex;
              const Icon = page.icon;
              return (
                <button
                  key={page.href}
                  id={`page-${page.href}`}
                  role="option"
                  aria-selected={active}
                  type="button"
                  onMouseEnter={() => setActiveIndex(itemIndex)}
                  onClick={() => navigateTo(page.href)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                    active ? "bg-accent text-foreground" : "hover:bg-muted/70"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{page.label}</p>
                      <p className="truncate text-xs text-muted-foreground">{page.description}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Hints */}
      <div className="flex items-center justify-between border-t bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-3">
          <span>
            <kbd className="rounded border bg-card px-1.5 py-0.5 font-mono text-[10px]">↑↓</kbd>{" "}
            navigate
          </span>
          <span>
            <kbd className="rounded border bg-card px-1.5 py-0.5 font-mono text-[10px]">↵</kbd>{" "}
            open
          </span>
          <span>
            <kbd className="rounded border bg-card px-1.5 py-0.5 font-mono text-[10px]">esc</kbd>{" "}
            close
          </span>
        </div>
        <span>Tour Sri Quick Search</span>
      </div>
    </dialog>
  );
}
