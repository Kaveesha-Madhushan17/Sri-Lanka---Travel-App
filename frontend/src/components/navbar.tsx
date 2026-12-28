"use client";
// Fixed top navigation bar:
// - Seamless transparent white text at the very top of `/` (no dark edge line!).
// - Sleek Black Glass (`bg-black/55 backdrop-blur-xl text-white`) while scrolling
//   through the cinematic dark hero on `/`.
// - Respects Light / Dark mode below the hero and on all inner pages, with a crisp
//   Sun/Moon toggle, explicit Home button, Travel Guides dropdown, and Ctrl+K search.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  Heart,
  Landmark,
  Languages,
  LogOut,
  Menu,
  Moon,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  TrainFront,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { CommandPalette } from "@/components/command-palette";
import { CURRENCY_LIST, useCurrency } from "@/components/currency-provider";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import type { SupportedCurrency } from "@/lib/api/client";

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/destinations", label: "Destinations" },
  { href: "/map", label: "Map" },
  { href: "/getting-around", label: "Getting Around" },
  { href: "/culture", label: "Culture" },
  { href: "/essentials", label: "Essentials" },
  { href: "/food", label: "Food" },
  { href: "/toolkit", label: "Smart Toolkit" },
  { href: "/plan", label: "Plan a Trip" },
  { href: "/chat", label: "Ask AI" },
  { href: "/lens", label: "Photo Lens" },
];

const GUIDE_LINKS = [
  {
    href: "/toolkit",
    label: "Smart Toolkit & Translator",
    description: "EN↔SI/TA speech, currency, tuk-tuk meter & Poya",
    icon: Languages,
  },
  {
    href: "/getting-around",
    label: "Getting Around",
    description: "Scenic trains, buses, tuk-tuks & drivers",
    icon: TrainFront,
  },
  {
    href: "/culture",
    label: "Culture & Etiquette",
    description: "Temple dress code, Poya days & greetings",
    icon: Landmark,
  },
  {
    href: "/essentials",
    label: "Travel Essentials",
    description: "ETA visa, LKR cash, SIMs & safety",
    icon: ShieldCheck,
  },
  {
    href: "/food",
    label: "Sri Lankan Food",
    description: "Rice & curry, kottu, hoppers & spice levels",
    icon: UtensilsCrossed,
  },
];

type NavVisualMode = "transparent" | "black-glass" | "surface";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { currency, setCurrency } = useCurrency();
  const { theme, toggleTheme } = useTheme();
  const { info } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [heroEndY, setHeroEndY] = useState(0);

  const dropdownRef = useRef<HTMLLIElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const isHome = pathname === "/";

  // Track scroll position & exact hero bottom so navbar stays sleek Black Glass
  // throughout the entire dark cinematic journey on `/`, then matches Light/Dark mode below.
  useEffect(() => {
    const updateScroll = () => {
      setScrollY(window.scrollY);
      const heroEl = document.getElementById("cinematic-hero-section");
      if (heroEl) {
        setHeroEndY(heroEl.offsetTop + heroEl.offsetHeight - 80);
      } else {
        setHeroEndY(0);
      }
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
    };
  }, [pathname]);

  useEffect(() => {
    setMenuOpen(false);
    setGuidesOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!guidesOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setGuidesOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setGuidesOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [guidesOpen]);

  function openGuidesHover() {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setGuidesOpen(true);
  }

  function scheduleGuidesClose() {
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setGuidesOpen(false);
    }, 120);
  }

  async function handleLogout() {
    await logout();
    setMenuOpen(false);
    info("Signed out", "See you again on Tour Sri.");
    router.push("/");
  }

  // Visual mode:
  // 1. Very top of `/` (scrollY <= 30, menu closed): completely seamless transparent (no border!)
  // 2. Scrolling inside the cinematic hero on `/`: sleek Black Glass (`bg-black/55 backdrop-blur-xl`)
  // 3. Below the hero on `/` OR on inner pages: theme surface (light frosted in light mode, dark obsidian glass in dark mode)
  const inHomeHero = isHome && (heroEndY === 0 || scrollY < heroEndY);
  const mode: NavVisualMode = menuOpen
    ? "surface"
    : inHomeHero
      ? scrollY <= 30
        ? "transparent"
        : "black-glass"
      : "surface";

  const isDarkBar = mode === "transparent" || mode === "black-glass";

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const guidesActive = GUIDE_LINKS.some((g) => isActive(g.href));

  const linkClass = (active: boolean) =>
    `relative inline-flex h-9 items-center rounded-md px-3 text-sm font-medium transition-colors ${
      isDarkBar
        ? active
          ? "text-white"
          : "text-white/85 hover:bg-white/10 hover:text-white"
        : active
          ? "text-primary"
          : "text-foreground/80 hover:bg-accent hover:text-foreground"
    }`;

  const headerClasses =
    mode === "transparent"
      ? "bg-transparent text-white"
      : mode === "black-glass"
        ? "border-b border-white/10 bg-black/55 text-white backdrop-blur-xl shadow-lg"
        : "border-b border-border/80 bg-background/85 text-foreground backdrop-blur-xl";

  return (
    <>
      <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${headerClasses}`}>
        <nav
          className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4"
          aria-label="Main"
        >
          {/* Logo */}
          <Link
            href="/"
            className={`shrink-0 font-display text-xl font-bold tracking-tight transition-colors ${
              isDarkBar ? "text-white" : "text-primary"
            }`}
          >
            Tour Sri
          </Link>

          {/* Desktop primary links */}
          <ul className="hidden items-center gap-0.5 lg:flex">
            <li>
              <Link href="/" className={linkClass(isActive("/"))}>
                Home
                {isActive("/") && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </Link>
            </li>

            <li>
              <Link href="/destinations" className={linkClass(isActive("/destinations"))}>
                Destinations
                {isActive("/destinations") && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </Link>
            </li>

            <li>
              <Link href="/map" className={linkClass(isActive("/map"))}>
                Map
                {isActive("/map") && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </Link>
            </li>

            {/* Travel Guides Dropdown */}
            <li
              ref={dropdownRef}
              className="relative"
              onMouseEnter={openGuidesHover}
              onMouseLeave={scheduleGuidesClose}
            >
              <button
                type="button"
                aria-expanded={guidesOpen}
                aria-haspopup="menu"
                onClick={() => setGuidesOpen((v) => !v)}
                className={`${linkClass(guidesActive)} gap-1`}
              >
                <span>Travel Guides</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    guidesOpen ? "rotate-180" : ""
                  }`}
                />
                {guidesActive && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </button>

              {guidesOpen && (
                <div
                  role="menu"
                  aria-label="Travel Guides"
                  className="absolute left-0 top-full mt-2 w-72 rounded-2xl border bg-card p-2 text-card-foreground shadow-xl"
                >
                  {GUIDE_LINKS.map((guide) => {
                    const Icon = guide.icon;
                    const active = isActive(guide.href);
                    return (
                      <Link
                        key={guide.href}
                        href={guide.href}
                        role="menuitem"
                        className={`flex items-start gap-3 rounded-xl p-2.5 transition-colors ${
                          active ? "bg-accent/70 text-primary" : "hover:bg-accent/50"
                        }`}
                      >
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-foreground">
                            {guide.label}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {guide.description}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </li>

            <li>
              <Link href="/plan" className={linkClass(isActive("/plan"))}>
                Plan a Trip
                {isActive("/plan") && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </Link>
            </li>

            <li>
              <Link href="/chat" className={linkClass(isActive("/chat"))}>
                Ask AI
                {isActive("/chat") && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </Link>
            </li>

            <li>
              <Link href="/lens" className={`${linkClass(isActive("/lens"))} gap-1.5`}>
                <Camera className="h-3.5 w-3.5" />
                <span>Lens</span>
                {isActive("/lens") && (
                  <span
                    className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full ${
                      isDarkBar ? "bg-amber-300" : "bg-primary"
                    }`}
                  />
                )}
              </Link>
            </li>
          </ul>

          {/* Right actions */}
          <div className="hidden items-center gap-1.5 lg:flex">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className={`inline-flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs transition-colors ${
                isDarkBar
                  ? "border-white/20 bg-white/10 text-white/90 hover:bg-white/20"
                  : "border-input bg-muted/50 text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
              aria-label="Open quick search"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Search…</span>
              <kbd
                className={`hidden rounded border px-1 py-0.5 font-mono text-[10px] xl:inline ${
                  isDarkBar
                    ? "border-white/25 bg-white/10 text-white"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                Ctrl K
              </kbd>
            </button>

            {/* Global Live Currency Switcher Pill (USD / LKR / EUR / GBP) */}
            <select
              aria-label="Select display currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              className={`h-9 rounded-lg border px-2 text-xs font-semibold transition-colors ${
                isDarkBar
                  ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                  : "border-input bg-muted/50 text-foreground hover:bg-accent"
              }`}
              title="Switch display currency"
            >
              {CURRENCY_LIST.map((code) => (
                <option key={code} value={code} className="bg-card text-foreground">
                  {code}
                </option>
              ))}
            </select>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                isDarkBar
                  ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                  : "border-input bg-muted/50 text-foreground hover:bg-accent"
              }`}
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </button>

            <Button
              asChild
              size="sm"
              className={isDarkBar ? "bg-[#1f6f4a] text-white hover:bg-[#248257]" : ""}
            >
              <Link href="/plan">
                <Sparkles className="h-3.5 w-3.5" />
                Plan with AI
              </Link>
            </Button>

            {!loading && user ? (
              <div className="flex items-center gap-1 pl-0.5">
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className={isDarkBar ? "text-white hover:bg-white/10 hover:text-white" : ""}
                >
                  <Link href="/my-trips">
                    <Heart className="h-4 w-4" />
                    <span className="hidden xl:inline">My Trips</span>
                  </Link>
                </Button>
                {user.role === "admin" && (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className={
                      isDarkBar
                        ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                        : ""
                    }
                  >
                    <Link href="/admin">
                      <Shield className="h-4 w-4" />
                      Admin
                    </Link>
                  </Button>
                )}
                <span
                  className={`hidden items-center gap-1 px-1 text-xs font-medium xl:inline-flex ${
                    isDarkBar ? "text-white/80" : "text-muted-foreground"
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  {user.display_name}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  aria-label="Logout"
                  className={isDarkBar ? "text-white hover:bg-white/10 hover:text-white" : ""}
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : !loading ? (
              <div className="flex items-center gap-1 pl-0.5">
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className={isDarkBar ? "text-white hover:bg-white/10 hover:text-white" : ""}
                >
                  <Link href="/login">Login</Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className={
                    isDarkBar
                      ? "border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                      : ""
                  }
                >
                  <Link href="/register">Sign up</Link>
                </Button>
              </div>
            ) : null}
          </div>

          {/* Mobile controls */}
          <div className="flex items-center gap-1 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              onClick={toggleTheme}
              className={isDarkBar ? "text-white hover:bg-white/10 hover:text-white" : ""}
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Search destinations"
              onClick={() => setPaletteOpen(true)}
              className={isDarkBar ? "text-white hover:bg-white/10 hover:text-white" : ""}
            >
              <Search className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className={isDarkBar ? "text-white hover:bg-white/10 hover:text-white" : ""}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </nav>

        {/* Mobile grouped drawer */}
        {menuOpen && (
          <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t bg-background px-4 py-4 text-foreground lg:hidden">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setPaletteOpen(true);
              }}
              className="mb-4 flex w-full items-center gap-2 rounded-xl border bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground"
            >
              <Search className="h-4 w-4" />
              <span>Search places &amp; guides…</span>
            </button>

            <div className="space-y-4">
              <div>
                <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Explore
                </p>
                <div className="space-y-1">
                  <Link href="/" className="block rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">
                    Home
                  </Link>
                  <Link href="/destinations" className="block rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">
                    Destinations
                  </Link>
                  <Link href="/map" className="block rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">
                    Interactive Map
                  </Link>
                </div>
              </div>

              <div>
                <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Travel Guides
                </p>
                <div className="space-y-1">
                  {GUIDE_LINKS.map((guide) => {
                    const Icon = guide.icon;
                    return (
                      <Link
                        key={guide.href}
                        href={guide.href}
                        className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-accent"
                      >
                        <Icon className="h-4 w-4 text-primary" />
                        <span>{guide.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  AI Studio
                </p>
                <div className="space-y-1">
                  <Link href="/plan" className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-primary hover:bg-accent">
                    <Sparkles className="h-4 w-4" />
                    Plan a Trip (AI)
                  </Link>
                  <Link href="/chat" className="block rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">
                    Ask AI Concierge
                  </Link>
                  <Link href="/lens" className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">
                    <Camera className="h-4 w-4 text-primary" />
                    AI Photo Lens (Vision)
                  </Link>
                  <Link href="/toolkit" className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium hover:bg-accent">
                    <Languages className="h-4 w-4 text-primary" />
                    Smart Toolkit &amp; Speech Translator
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                {user ? (
                  <>
                    <Button asChild variant="outline" size="sm">
                      <Link href="/my-trips">
                        <Heart className="h-4 w-4 text-primary" />
                        My Trips
                      </Link>
                    </Button>
                    {user.role === "admin" && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/admin">
                          <Shield className="h-4 w-4 text-primary" />
                          Admin Panel
                        </Link>
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
                      <LogOut className="h-4 w-4" />
                      Logout ({user.display_name})
                    </Button>
                  </>
                ) : (
                  <>
                    <Button asChild variant="outline" size="sm">
                      <Link href="/login">Login</Link>
                    </Button>
                    <Button asChild size="sm">
                      <Link href="/register">Sign up</Link>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}
