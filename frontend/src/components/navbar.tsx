"use client";
// Navigation bar with primary links + auth-aware controls (Login/Register, My Trips, Admin, Logout).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart, LogOut, Menu, Shield, User, X } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";

export const NAV_LINKS = [
  { href: "/destinations", label: "Destinations" },
  { href: "/map", label: "Map" },
  { href: "/getting-around", label: "Getting Around" },
  { href: "/culture", label: "Culture" },
  { href: "/essentials", label: "Essentials" },
  { href: "/food", label: "Food" },
  { href: "/plan", label: "Plan a Trip" },
  { href: "/chat", label: "Ask AI" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, loading, logout } = useAuth();
  const { info } = useToast();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    setOpen(false);
    info("Signed out", "See you again on Tour Sri.");
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur">
      <nav
        className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3"
        aria-label="Main"
      >
        <Link href="/" className="shrink-0 text-lg font-bold text-primary">
          Tour Sri
        </Link>

        {/* Desktop primary links */}
        <ul className="hidden items-center gap-0.5 xl:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <Button asChild variant="ghost" size="sm">
                <Link href={l.href}>{l.label}</Link>
              </Button>
            </li>
          ))}
        </ul>

        {/* Desktop auth area */}
        <div className="hidden items-center gap-2 xl:flex">
          {!loading && user ? (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/my-trips">
                  <Heart className="h-4 w-4 text-primary" />
                  My Trips
                </Link>
              </Button>
              {user.role === "admin" && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin">
                    <Shield className="h-4 w-4 text-primary" />
                    Admin
                  </Link>
                </Button>
              )}
              <span className="inline-flex items-center gap-1 px-1 text-xs font-medium text-muted-foreground">
                <User className="h-3.5 w-3.5" />
                {user.display_name}
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </>
          ) : !loading ? (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Login</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">Sign up</Link>
              </Button>
            </>
          ) : null}
        </div>

        {/* Mobile menu toggle */}
        <Button
          variant="ghost"
          size="sm"
          className="xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </nav>

      {open && (
        <div className="border-t px-4 py-3 xl:hidden">
          <ul className="space-y-1">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="block rounded px-2 py-2 text-sm hover:bg-accent"
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
            {user ? (
              <>
                <Button asChild variant="outline" size="sm" onClick={() => setOpen(false)}>
                  <Link href="/my-trips">
                    <Heart className="h-4 w-4 text-primary" />
                    My Trips
                  </Link>
                </Button>
                {user.role === "admin" && (
                  <Button asChild variant="outline" size="sm" onClick={() => setOpen(false)}>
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
                <Button asChild variant="outline" size="sm" onClick={() => setOpen(false)}>
                  <Link href="/login">Login</Link>
                </Button>
                <Button asChild size="sm" onClick={() => setOpen(false)}>
                  <Link href="/register">Sign up</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
