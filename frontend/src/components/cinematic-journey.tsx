"use client";
// Full-screen 3D "Fly Through Sigiriya's Lion Mouth into Sri Lanka" scroll experience.
//
// Key visual polish:
// - At scroll = 0: the carved Sigiriya Lion Gate stays rock-solid edge-to-edge (no corner bending!),
//   with a mysterious deep dark-amber glowing sanctuary mist inside the open mouth (no sliced photo).
// - As you scroll: the dark mist inside the Lion's Mouth dissolves while the Lion Gate scales
//   straight through the mouth center (50% 66%) from 1.0 -> 9.2 so the stone fangs & giant brick
//   paws fly past your screen, opening into full sunrise Sigiriya and all 7 Sri Lanka wonders!
// - Zero letter-spacing on Sinhala/Tamil text so Sinhala & Tamil ligatures render cleanly.
// - Real GPS-projected Sri Lanka coastline HUD slides in once inside the Lion's Mouth.

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  ArrowDown,
  ArrowRight,
  Calendar,
  Compass,
  MapPin,
  Navigation,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { SCENES, type SceneItem } from "@/lib/scenes";

// Real GPS-projected Sri Lanka coastline (Jaffna Peninsula, Mannar, Kalpitiya, Trincomalee Bay,
// Batticaloa, Yala, Dondra Head, Galle, Colombo) projected uniformly into viewBox 0 0 180 260.
const SRI_LANKA_REAL_COASTLINE =
  "M 58.2 19.4 L 61.5 23.5 L 66.1 30.8 L 68.4 37.6 L 67.3 40.4 L 82.0 46.5 L 91.1 51.2 L 97.4 67.2 L 109.3 83.1 L 115.0 89.9 L 111.0 92.8 L 116.2 97.3 L 124.7 109.2 L 133.8 127.4 L 141.2 138.8 L 148.6 156.4 L 150.8 174.1 L 148.6 188.9 L 142.9 207.1 L 130.9 218.4 L 108.2 229.8 L 90.0 235.5 L 78.1 241.2 L 71.2 240.0 L 64.4 238.3 L 56.4 235.5 L 50.2 228.7 L 43.9 212.7 L 38.8 195.7 L 35.4 183.7 L 34.8 167.8 L 32.6 147.3 L 34.3 125.7 L 30.5 110.5 L 34.8 111.2 L 36.5 119.0 L 38.3 99.0 L 40.0 80.2 L 38.8 67.2 L 32.8 63.0 L 42.2 63.7 L 47.9 50.1 L 53.6 36.5 L 46.5 31.8 L 44.5 27.6 L 46.2 21.3 L 51.9 18.8 Z";

// Smooth geographic journey path connecting all 7 real GPS-projected stops
const FLIGHT_ROUTE_PATH =
  "M 87.7 125.3 C 85 140, 82 152, 81.0 163.0 C 82 172, 86 178, 89.4 182.7 C 95 185, 100 186, 104.8 186.8 C 118 194, 128 204, 130.8 215.5 C 122 228, 92 240, 71.3 239.6 C 65 239, 60 237, 56.8 235.1";

const PORTAL_END = 0.16;
const SCENE_SPAN = (1 - PORTAL_END) / SCENES.length;

function computeSceneIndex(progress: number): number {
  if (progress < PORTAL_END * 0.72) return -1;
  const raw = Math.floor((progress - PORTAL_END * 0.85) / SCENE_SPAN);
  return Math.max(0, Math.min(SCENES.length - 1, raw));
}

function DepthSceneLayer({
  scene,
  index,
  scrollYProgress,
}: {
  scene: SceneItem;
  index: number;
  scrollYProgress: MotionValue<number>;
}) {
  const isFirst = index === 0;
  const isLast = index === SCENES.length - 1;
  const start = PORTAL_END + index * SCENE_SPAN;
  const end = start + SCENE_SPAN;
  const portalIn = SCENE_SPAN * 0.45;

  const irisRadius = useTransform(
    scrollYProgress,
    isFirst ? [0, 1] : [Math.max(PORTAL_END, start - portalIn), start],
    isFirst ? [100, 100] : [0, 96],
  );
  const clipPath = useTransform(irisRadius, (r) =>
    isFirst || r >= 95 ? "circle(120% at 50% 54%)" : `circle(${r}% at 50% 54%)`,
  );

  const opacity = useTransform(
    scrollYProgress,
    isFirst
      ? [0, 1]
      : [Math.max(PORTAL_END, start - portalIn), Math.max(PORTAL_END, start - portalIn * 0.55), start],
    isFirst ? [1, 1] : [0, 0.92, 1],
  );

  const scale = useTransform(
    scrollYProgress,
    isFirst
      ? [0, PORTAL_END, end, Math.min(1, end + portalIn)]
      : [Math.max(PORTAL_END, start - portalIn), start, end, Math.min(1, end + portalIn)],
    isFirst ? [0.9, 1.04, 1.15, 1.28] : [0.82, 1.02, 1.13, isLast ? 1.16 : 1.28],
  );

  const panX = useTransform(
    scrollYProgress,
    isFirst ? [0, end] : [Math.max(PORTAL_END, start - portalIn), isLast ? 1 : end + portalIn],
    index % 2 === 0 ? ["1.5%", "-1.5%"] : ["-1.5%", "1.5%"],
  );

  return (
    <motion.div
      style={{
        clipPath,
        opacity,
        zIndex: index + 1,
      }}
      className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
    >
      <motion.div
        style={{ scale, x: panX }}
        className="absolute inset-[-3%] will-change-transform"
      >
        <Image
          src={scene.image}
          alt={`${scene.name} — ${scene.region}, Sri Lanka`}
          fill
          sizes="100vw"
          quality={80}
          priority={isFirst}
          className="object-cover"
        />
      </motion.div>

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#06100b]/90 via-black/20 to-black/40"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#06100b]/75 via-black/20 to-transparent"
      />
    </motion.div>
  );
}

/**
 * Foreground Sigiriya Stone Lion Portal:
 * - Rock-solid edge-to-edge (ZERO corner-bending tilt!).
 * - At rest (scroll = 0), a mysterious dark golden-mist veil fills the open mouth cavity so
 *   no sliced background image peeks through; as you scroll into the mouth, the golden mist
 *   dissolves cleanly to reveal sunrise Sigiriya right as the fangs rush past the viewport!
 */
function SigiriyaLionPortalLayer({
  scrollYProgress,
}: {
  scrollYProgress: MotionValue<number>;
}) {
  const portalScale = useTransform(
    scrollYProgress,
    [0, PORTAL_END * 0.35, PORTAL_END * 0.72, PORTAL_END * 1.05],
    [1.0, 1.85, 4.4, 9.2],
  );

  const portalOpacity = useTransform(
    scrollYProgress,
    [0, PORTAL_END * 0.78, PORTAL_END * 1.04],
    [1, 1, 0],
  );

  // Dark mystical golden-glow cavern veil inside the mouth:
  // Opaque & mysterious at scroll=0, dissolves smoothly as you dive into the mouth!
  const mouthVeilOpacity = useTransform(
    scrollYProgress,
    [0, PORTAL_END * 0.25, PORTAL_END * 0.7],
    [1, 0.72, 0],
  );

  return (
    <>
      {/* Cavern dark-gold mist veil BEHIND the Lion stone cutouts (z-20) so it ONLY fills the mouth! */}
      <motion.div
        aria-hidden="true"
        style={{
          opacity: mouthVeilOpacity,
          zIndex: 20,
          background:
            "radial-gradient(ellipse 18% 26% at 50% 66%, rgba(217,119,6,0.38) 0%, rgba(18,12,7,0.92) 48%, rgba(6,10,8,0.98) 100%)",
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Ancient Carved Stone Sigiriya Lion Gate (z-24) — flat-locked, straight zoom into mouth */}
      <motion.div
        aria-hidden="true"
        style={{
          opacity: portalOpacity,
          scale: portalScale,
          transformOrigin: "50% 66%",
          zIndex: 24,
        }}
        className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
      >
        <Image
          src="/scenes/sigiriya-lion-portal.webp"
          alt=""
          fill
          sizes="100vw"
          quality={80}
          priority
          style={{ objectPosition: "50% 66%" }}
          className="object-cover"
        />

        {/* Smooth seamless top & bottom gradients (no harsh horizontal bar line!) */}
        <div className="absolute inset-x-0 top-0 h-[48%] bg-gradient-to-b from-black/70 via-black/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[28%] bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
      </motion.div>
    </>
  );
}

function SriLankaRouteHud({
  activeSceneIndex,
  scrollYProgress,
  onSelectScene,
}: {
  activeSceneIndex: number;
  scrollYProgress: MotionValue<number>;
  onSelectScene: (index: number) => void;
}) {
  const routeDraw = useTransform(scrollYProgress, [PORTAL_END, 0.97], [0.02, 1]);

  return (
    <motion.aside
      key="srilanka-route-hud"
      initial={{ opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 28 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Real Sri Lanka island route map"
      className="absolute right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 rounded-3xl border border-white/15 bg-black/50 p-4 text-white shadow-2xl backdrop-blur-md lg:flex"
    >
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-200/90">
        <Navigation className="h-3 w-3" />
        <span>Sri Lanka Route</span>
      </div>

      <div className="relative h-[230px] w-[156px]">
        <svg
          viewBox="0 0 180 260"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Animated journey route across real Sri Lanka coastline"
        >
          <defs>
            <linearGradient id="tourSriRouteGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <filter id="routeGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            d={SRI_LANKA_REAL_COASTLINE}
            fill="rgba(31, 111, 74, 0.24)"
            stroke="rgba(255, 255, 255, 0.45)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          <path
            d={FLIGHT_ROUTE_PATH}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.4"
            strokeDasharray="3 4"
          />

          <motion.path
            d={FLIGHT_ROUTE_PATH}
            fill="none"
            stroke="url(#tourSriRouteGrad)"
            strokeWidth="2.8"
            strokeLinecap="round"
            filter="url(#routeGlow)"
            style={{ pathLength: routeDraw }}
          />

          {SCENES.map((scene, idx) => {
            const isActive = activeSceneIndex === idx;
            const isVisited = activeSceneIndex > idx;
            return (
              <g
                key={scene.slug}
                onClick={() => onSelectScene(idx)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`Fly to ${scene.name}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectScene(idx);
                  }
                }}
              >
                {isActive && (
                  <motion.circle
                    cx={scene.mapX}
                    cy={scene.mapY}
                    r={9.5}
                    fill={scene.accent}
                    initial={{ scale: 0.6, opacity: 0.85 }}
                    animate={{ scale: [0.8, 1.75, 0.8], opacity: [0.75, 0.1, 0.75] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  />
                )}
                <circle
                  cx={scene.mapX}
                  cy={scene.mapY}
                  r={isActive ? 5 : isVisited ? 3.5 : 2.8}
                  fill={isActive ? "#ffffff" : isVisited ? scene.accent : "rgba(255,255,255,0.5)"}
                  stroke={isActive ? scene.accent : "rgba(0,0,0,0.45)"}
                  strokeWidth={isActive ? 2.2 : 1}
                />
                <title>{`${idx + 1}. ${scene.name}`}</title>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="w-full space-y-1 border-t border-white/15 pt-2.5">
        {SCENES.map((scene, idx) => {
          const isActive = activeSceneIndex === idx;
          return (
            <button
              key={scene.slug}
              type="button"
              onClick={() => onSelectScene(idx)}
              aria-current={isActive ? "true" : undefined}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] transition-all ${
                isActive
                  ? "bg-white/15 font-semibold text-white"
                  : "text-white/60 hover:bg-white/10 hover:text-white/95"
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: isActive ? scene.accent : "rgba(255,255,255,0.35)",
                  }}
                />
                <span className="truncate">
                  {scene.name.replace(" Rock Fortress", "").replace(" National Park", "")}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[10px] opacity-70">0{idx + 1}</span>
            </button>
          );
        })}
      </div>
    </motion.aside>
  );
}

export function CinematicJourney() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReduced = useReducedMotion();
  const [activeSceneIndex, setActiveSceneIndex] = useState(-1);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  useEffect(() => {
    const syncFromScroll = () => {
      if (window.scrollY <= 30) {
        setActiveSceneIndex(-1);
        return;
      }
      setActiveSceneIndex(computeSceneIndex(scrollYProgress.get()));
    };

    syncFromScroll();
    window.addEventListener("scroll", syncFromScroll, { passive: true });
    return () => window.removeEventListener("scroll", syncFromScroll);
  }, [scrollYProgress]);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const next = window.scrollY <= 30 ? -1 : computeSceneIndex(latest);
    setActiveSceneIndex((prev) => (prev === next ? prev : next));
  });

  function scrollToScene(sceneIdx: number) {
    const section = sectionRef.current;
    if (!section) return;
    const sectionTop = section.getBoundingClientRect().top + window.scrollY;
    const totalScrollable = section.offsetHeight - window.innerHeight;
    const targetProgress = PORTAL_END + sceneIdx * SCENE_SPAN + SCENE_SPAN * 0.25;
    window.scrollTo({
      top: sectionTop + targetProgress * totalScrollable,
      behavior: "smooth",
    });
  }

  if (prefersReduced) {
    return (
      <section
        id="cinematic-hero-section"
        aria-label="Discover Sri Lanka iconic destinations"
        className="bg-[#08120d] text-white"
      >
        <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-6 text-center">
          <Image
            src={SCENES[0].image}
            alt={SCENES[0].name}
            fill
            sizes="100vw"
            quality={80}
            priority
            className="object-cover"
          />
          <div className="absolute inset-0 bg-black/55" aria-hidden="true" />
          <div className="relative z-10 max-w-3xl space-y-5">
            <h1 className="font-display text-[clamp(3rem,2rem+4.5vw,5.75rem)] font-medium leading-none tracking-tight">
              <span className="font-normal italic text-amber-200/95">Discover</span> Sri Lanka
            </h1>
            <p className="text-lg tracking-normal text-white/85">ශ්‍රී ලංකාව</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button asChild size="lg" className="rounded-full px-6">
                <Link href="/destinations">
                  <Compass className="h-4 w-4" />
                  Explore destinations
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-white/50 bg-white/10 px-6 text-white hover:bg-white hover:text-[#143022]"
              >
                <Link href="/plan">
                  <Sparkles className="h-4 w-4" />
                  Plan with AI
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {SCENES.map((scene, idx) => (
          <div key={scene.slug} className="relative flex min-h-svh items-end overflow-hidden pb-16">
            <Image
              src={scene.image}
              alt={`${scene.name} — ${scene.region}, Sri Lanka`}
              fill
              sizes="100vw"
              quality={80}
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
            />
            <div className="relative z-10 mx-auto w-full max-w-6xl px-6 sm:px-10">
              <div className="max-w-xl space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-200/90">
                  0{idx + 1} / 0{SCENES.length} · {scene.kicker}
                </p>
                <h2 className="font-display text-4xl font-semibold sm:text-5xl">{scene.name}</h2>
                <p className="text-lg tracking-normal text-white/85">{scene.sinhalaName}</p>
                <p className="text-sm text-white/90 sm:text-base">{scene.description}</p>
                <Link
                  href={`/destinations/${scene.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/15 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white hover:text-[#143022]"
                >
                  Explore {scene.name}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </section>
    );
  }

  const activeScene = activeSceneIndex >= 0 ? SCENES[activeSceneIndex] : null;
  const nextScene =
    activeSceneIndex >= 0 && activeSceneIndex < SCENES.length - 1
      ? SCENES[activeSceneIndex + 1]
      : null;

  // Temple-door parting animation: as you begin scrolling into the Lion's Mouth,
  // "Discover" glides left and "Sri Lanka" glides right like opening sanctuary gates!
  const leftGateX = useTransform(scrollYProgress, [0, PORTAL_END * 0.7], [0, -96]);
  const rightGateX = useTransform(scrollYProgress, [0, PORTAL_END * 0.7], [0, 96]);
  const gateOpacity = useTransform(scrollYProgress, [0, PORTAL_END * 0.55], [1, 0]);

  return (
    <section
      id="cinematic-hero-section"
      ref={sectionRef}
      aria-label="Enter through the Sigiriya Lion Gate and fly across Sri Lanka"
      style={{ height: `${(SCENES.length + 2) * 100}svh` }}
      className="relative bg-[#06100b]"
    >
      {/* Pinned 3D Stage */}
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        {/* Interior 3D Depth Tunnel of 7 Sri Lanka Wonders */}
        {SCENES.map((scene, index) => (
          <DepthSceneLayer
            key={scene.slug}
            scene={scene}
            index={index}
            scrollYProgress={scrollYProgress}
          />
        ))}

        {/* Foreground Sigiriya Stone Lion Portal (flat edge-to-edge, dark glowing mouth at rest) */}
        <SigiriyaLionPortalLayer scrollYProgress={scrollYProgress} />

        {/* Outside Lion Gate Split Poster vs Inside Active Scene Card:
            Avoid `mode="wait"` so rapid scroll-up never deadlocks an exiting scene card! */}
        <AnimatePresence initial={false}>
          {activeSceneIndex === -1 ? (
            <motion.div
              key="lion-gate-intro"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.18 } }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between px-6 pb-7 pt-20 text-white sm:px-10 sm:pb-9"
            >
              {/* Mobile fallback title (< md): compact top header so the Lion's face & mouth stay clear */}
              <div className="pointer-events-auto flex flex-col items-center text-center md:hidden">
                <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-amber-200 drop-shadow">
                  The Lion Gate · Sigiriya
                </span>
                <h1 className="hero-glow-ivory mt-1 font-display text-4xl font-semibold leading-tight">
                  <span className="font-normal italic text-amber-200">Discover</span> Sri Lanka
                </h1>
                <p className="mt-1 text-sm font-medium tracking-normal text-white/90 drop-shadow">
                  ශ්‍රී ලංකාව · இலங்கை
                </p>
              </div>

              {/* Desktop Split Movie-Poster Lockup (md+):
                  Left flank = "Discover", Center 36% = 100% UNOBSTRUCTED Lion Face, Right flank = "Sri Lanka" */}
              <div className="relative hidden flex-1 items-center justify-between md:grid md:grid-cols-12 md:gap-4">
                {/* Seamless soft ambient dark spotlight behind left & right flanks (no hard box edges!) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-10 inset-y-0 -z-10"
                  style={{
                    background:
                      "radial-gradient(ellipse 30% 42% at 17% 50%, rgba(0,0,0,0.65) 0%, transparent 72%), radial-gradient(ellipse 30% 42% at 83% 50%, rgba(0,0,0,0.65) 0%, transparent 72%)",
                  }}
                />

                {/* Left Gate: Breathing Golden-Glow "Discover" */}
                <motion.div
                  style={{ x: leftGateX, opacity: gateOpacity }}
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -56, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className="col-span-4 flex flex-col items-end pr-4 text-right will-change-transform lg:pr-8"
                >
                  <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-black/55 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-amber-200 shadow-md backdrop-blur-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" aria-hidden="true" />
                    The Lion Gate · Sigiriya
                  </span>
                  <h1 className="hero-glow-gold bg-gradient-to-b from-amber-50 via-amber-300 to-amber-500 bg-clip-text pb-1 font-display text-[clamp(3.3rem,2.4rem+3.8vw,6rem)] font-semibold italic leading-[0.98] tracking-tight text-transparent">
                    Discover
                  </h1>
                  <span
                    className="mt-2.5 h-[2px] w-32 rounded-full bg-gradient-to-l from-amber-300 via-amber-200 to-transparent shadow-[0_0_16px_rgba(251,191,36,0.95)]"
                    aria-hidden="true"
                  />
                </motion.div>

                {/* Center 4 columns left 100% empty so the Lion's eyes, nose, mane & mouth shine unobstructed */}
                <div className="col-span-4" aria-hidden="true" />

                {/* Right Gate: Breathing Luminous "Sri Lanka" + Sinhala/Tamil */}
                <motion.div
                  style={{ x: rightGateX, opacity: gateOpacity }}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 56, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className="col-span-4 flex flex-col items-start pl-4 text-left will-change-transform lg:pl-8"
                >
                  <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/30 bg-black/55 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-white/95 shadow-md backdrop-blur-sm">
                    Pearl of the Indian Ocean
                  </span>
                  <span className="hero-glow-ivory font-display text-[clamp(3.3rem,2.4rem+3.8vw,6rem)] font-bold leading-[0.98] tracking-tight text-white">
                    Sri Lanka
                  </span>
                  <span
                    className="mt-2.5 h-[2px] w-32 rounded-full bg-gradient-to-r from-amber-300 via-white/90 to-transparent shadow-[0_0_16px_rgba(251,191,36,0.9)]"
                    aria-hidden="true"
                  />
                  {/* tracking-normal preserves exact Sinhala & Tamil ligature shaping */}
                  <p className="mt-2.5 rounded-full border border-amber-200/20 bg-black/45 px-3.5 py-1 text-sm font-medium tracking-normal text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.2)] backdrop-blur-sm lg:text-base">
                    ශ්‍රී ලංකාව · இலங்கை
                  </p>
                </motion.div>
              </div>

              {/* Lower action bar framed cleanly along the bottom stone steps */}
              <motion.div
                style={{ opacity: gateOpacity }}
                className="pointer-events-auto flex flex-col items-center gap-3"
              >
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => scrollToScene(0)}
                    className="rounded-full bg-amber-500 px-6 font-semibold text-[#142018] shadow-[0_8px_30px_rgba(245,158,11,0.45)] hover:bg-amber-400"
                  >
                    <span>Enter the Lion&apos;s Mouth</span>
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="rounded-full border-white/50 bg-black/50 px-6 text-white backdrop-blur-md hover:bg-white hover:text-[#143022]"
                  >
                    <Link href="/plan">
                      <Sparkles className="h-4 w-4" />
                      Plan with AI
                    </Link>
                  </Button>
                </div>

                <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/90 drop-shadow">
                  <span className="inline-flex h-5 w-3.5 items-start justify-center rounded-full border border-white/60 p-0.5">
                    <motion.span
                      animate={{ y: [0, 7, 0], opacity: [1, 0.25, 1] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                      className="block h-1.5 w-0.5 rounded-full bg-amber-300"
                    />
                  </span>
                  <span>Scroll to fly through the Lion&apos;s Mouth</span>
                </p>
              </motion.div>
            </motion.div>
          ) : activeScene ? (
            <motion.div
              key={activeScene.slug}
              initial={{ opacity: 0, y: 26, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, transition: { duration: 0.16 } }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-x-0 bottom-12 z-30 mx-auto max-w-6xl px-6 sm:bottom-14 sm:px-10"
            >
              <div className="flex flex-col items-start justify-between gap-6 lg:mr-52 lg:flex-row lg:items-end">
                <div className="pointer-events-auto max-w-xl rounded-3xl border border-white/15 bg-black/50 p-6 text-white shadow-2xl backdrop-blur-md sm:p-7">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em]">
                    <span
                      className="rounded-full px-2.5 py-0.5 font-mono text-[#0d1812]"
                      style={{ backgroundColor: activeScene.accent }}
                    >
                      0{activeSceneIndex + 1} / 0{SCENES.length}
                    </span>
                    <span className="text-white/85">{activeScene.journeyLeg}</span>
                  </div>

                  <div className="mt-3 space-y-1">
                    <h2 className="font-display text-[clamp(2rem,1.5rem+2.5vw,3.4rem)] font-semibold leading-[1.06] tracking-tight">
                      {activeScene.name}
                    </h2>
                    <p className="text-base font-medium tracking-normal text-amber-100/90 sm:text-lg">
                      {activeScene.sinhalaName} ·{" "}
                      <span className="text-sm font-normal text-white/75">{activeScene.kicker}</span>
                    </p>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-white/90 sm:text-[15px]">
                    {activeScene.description}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-white/90">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1">
                      <MapPin className="h-3.5 w-3.5" style={{ color: activeScene.accent }} />
                      {activeScene.region}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono">
                      {activeScene.coords}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1">
                      <Calendar className="h-3.5 w-3.5" style={{ color: activeScene.accent }} />
                      {activeScene.bestTime}
                    </span>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Link
                      href={`/destinations/${activeScene.slug}`}
                      className="group inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#12261c] shadow-md transition-all hover:bg-amber-300"
                    >
                      <span>Explore Guide</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>

                    {nextScene && (
                      <button
                        type="button"
                        onClick={() => scrollToScene(activeSceneIndex + 1)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/20"
                      >
                        <span>Next: {nextScene.name.replace(" National Park", "")}</span>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Real Sri Lanka Route Map HUD: slides in once you enter through the Lion's Mouth */}
        <AnimatePresence>
          {activeSceneIndex >= 0 && (
            <SriLankaRouteHud
              activeSceneIndex={activeSceneIndex}
              scrollYProgress={scrollYProgress}
              onSelectScene={scrollToScene}
            />
          )}
        </AnimatePresence>

        {/* Mobile/Tablet stop indicator */}
        {activeScene && (
          <div className="pointer-events-none absolute right-5 top-20 z-30 rounded-full border border-white/20 bg-black/50 px-3 py-1 font-mono text-xs text-white backdrop-blur-md lg:hidden">
            0{activeSceneIndex + 1} / 0{SCENES.length}
          </div>
        )}

        {/* Thin continuous progress bar */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-30 h-1 bg-white/15">
          <motion.div
            style={{ scaleX: scrollYProgress }}
            className="h-full w-full origin-left bg-gradient-to-r from-amber-400 via-emerald-400 to-sky-400"
          />
        </div>
      </div>
    </section>
  );
}
