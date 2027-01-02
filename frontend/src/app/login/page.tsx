"use client";
// /login — Ceylon Sanctuary Split-Screen Auth (Sigiriya sunrise photography + httpOnly JWT login / Google OAuth).

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Compass, Heart, Sparkles } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ApiError,
  getAuthConfig,
  getGoogleLoginUrl,
  loginUser,
} from "@/lib/api/client";
import { safeInternalPath } from "@/lib/utils";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUserDirect } = useAuth();
  const { success, error: toastError } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    getAuthConfig()
      .then((cfg) => setGoogleEnabled(cfg.google_oauth_enabled))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await loginUser({ email, password });
      await setUserDirect(user);
      success(`Welcome back, ${user.display_name}!`, "You are now signed in.");
      const nextPath = searchParams.get("next");
      router.push(safeInternalPath(nextPath, "/my-trips"));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Login failed. Please try again.";
      setError(msg);
      toastError("Sign in failed", msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-8.5rem)] max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-12">
      {/* Left Cinematic Sri Lanka Panel */}
      <div className="relative hidden min-h-[540px] flex-col justify-between overflow-hidden rounded-3xl border border-border/60 bg-[#0b2318] p-8 text-white shadow-xl lg:col-span-6 lg:flex">
        <Image
          src="/scenes/sigiriya.jpg"
          alt="Sigiriya Rock Fortress at sunrise"
          fill
          sizes="50vw"
          quality={80}
          className="object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#07150e]/95 via-[#0a2116]/50 to-[#07150e]/40"
        />

        <div className="relative z-10 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span>Ayubowan · ආයුබෝවන්</span>
        </div>

        <div className="relative z-10 space-y-4">
          <h2 className="font-display text-3xl font-semibold leading-tight">
            Your Sri Lanka journey, saved in one sanctuary.
          </h2>
          <p className="text-sm leading-relaxed text-emerald-50/85">
            Bookmark ancient ruins, misty tea viewpoints, and multi-agent AI itineraries with live
            weather backups and verified entry fees.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs text-white/90">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1 backdrop-blur-sm">
              <Heart className="h-3.5 w-3.5 text-amber-300" /> Saved Favourites
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> AI Trip Plans
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1 backdrop-blur-sm">
              <Compass className="h-3.5 w-3.5 text-amber-300" /> Interactive Maps
            </span>
          </div>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="mx-auto w-full max-w-md lg:col-span-6">
        <Card className="shadow-md">
          <CardHeader className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Traveller Account
            </p>
            <CardTitle className="text-3xl text-foreground">Welcome back</CardTitle>
            <p className="text-sm text-muted-foreground">
              Sign in to save favourite places and manage your Sri Lanka trips.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-email" className="text-sm font-medium">
                  Email address
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-11 rounded-xl border border-input bg-background px-3.5 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-password" className="text-sm font-medium">
                  Password
                </label>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-11 rounded-xl border border-input bg-background px-3.5 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? "Signing in…" : "Sign in"}
              </Button>
            </form>

            {googleEnabled && (
              <div className="space-y-3 pt-1">
                <div className="relative text-center text-xs text-muted-foreground">
                  <span className="bg-card px-2">or</span>
                </div>
                <Button asChild variant="outline" className="w-full" size="lg">
                  <a href={getGoogleLoginUrl()}>Continue with Google</a>
                </Button>
              </div>
            )}

            <p className="text-center text-sm text-muted-foreground">
              New to Tour Sri?{" "}
              <Link href="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
                Create an account
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
