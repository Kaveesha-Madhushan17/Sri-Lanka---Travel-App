// 4-column editorial site footer with live backend operational indicator.
import Link from "next/link";

import { BackendStatusDot } from "@/components/backend-status-dot";

const FOOTER_COLUMNS = [
  {
    heading: "Explore",
    links: [
      { href: "/destinations", label: "All Destinations" },
      { href: "/map", label: "Interactive Map" },
      { href: "/destinations?category=beach", label: "Beaches & Coasts" },
      { href: "/destinations?category=culture-heritage", label: "Culture & Heritage" },
      { href: "/destinations?category=wildlife", label: "Wildlife & Safaris" },
    ],
  },
  {
    heading: "Travel Guides",
    links: [
      { href: "/getting-around", label: "Getting Around" },
      { href: "/culture", label: "Culture & Etiquette" },
      { href: "/essentials", label: "Travel Essentials" },
      { href: "/food", label: "Sri Lankan Food" },
    ],
  },
  {
    heading: "AI Tools",
    links: [
      { href: "/plan", label: "4-Agent Trip Planner" },
      { href: "/chat", label: "Voice AI Concierge (RAG)" },
      { href: "/lens", label: "AI Photo Lens (Vision)" },
      { href: "/toolkit", label: "Smart Toolkit & Translator" },
      { href: "/my-trips", label: "My Saved Trips" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t bg-muted/60">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="space-y-3">
              <h3 className="font-display text-base font-semibold tracking-tight text-foreground">
                {col.heading}
              </h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="transition-colors hover:text-primary"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* About column */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold tracking-tight text-primary">
              Tour Sri
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Accurate fees, monsoon-aware seasons, practical etiquette and AI-powered trip
              planning — built for curious travellers exploring Sri Lanka.
            </p>
            <div className="pt-1">
              <BackendStatusDot />
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t pt-6 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Tour Sri — everything a traveller needs for Sri Lanka.</p>
          <p>Next.js · FastAPI · PostgreSQL + pgvector · LangGraph</p>
        </div>
      </div>
    </footer>
  );
}
