"use client";
// /register — Ceylon Sanctuary Split-Screen Registration (Mirissa sunset photography + Argon2id backend).

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldCheck, Sparkles } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, registerUser } from "@/lib/api/client";

export default function RegisterPage() {
  const router = useRouter();
  const { setUserDirect } = useAuth();
  const { success, error: toastError } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await registerUser({
        display_name: displayName,
        email,
        password,
        country: country.trim() || undefined,
      });
      await setUserDirect(user);
      success(`Welcome to Tour Sri, ${user.display_name}!`, "Your account is ready.");
      router.push("/my-trips");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Registration failed.";
      setError(msg);
      toastError("Registration failed", msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-8.5rem)] max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-12">
      {/* Left Cinematic Photography Panel */}
      <div className="relative hidden min-h-[580px] flex-col justify-between overflow-hidden rounded-3xl border border-border/60 bg-[#0b2318] p-8 text-white shadow-xl lg:col-span-6 lg:flex">
        <Image
          src="/scenes/mirissa.jpg"
          alt="Mirissa golden beach at sunset"
          fill
          sizes="50vw"
          quality={80}
          className="object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#07150e]/95 via-[#0a2116]/45 to-[#07150e]/40"
        />

        <div className="relative z-10 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span>Start Your Island Story</span>
        </div>

        <div className="relative z-10 space-y-4">
          <h2 className="font-display text-3xl font-semibold leading-tight">
            Craft bespoke Sri Lanka itineraries in seconds.
          </h2>
          <p className="text-sm leading-relaxed text-emerald-50/85">
            Create a free traveller account to save custom 4-agent AI trip plans, track favourite
            destinations and access monsoon-aware guides anywhere.
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs text-white/90">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Free AI Trip Saving
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3 py-1 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" /> Argon2id + httpOnly Security
            </span>
          </div>
        </div>
      </div>

      {/* Right Registration Form */}
      <div className="mx-auto w-full max-w-md lg:col-span-6">
        <Card className="shadow-md">
          <CardHeader className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Join Tour Sri
            </p>
            <CardTitle className="text-3xl text-foreground">Create your account</CardTitle>
            <p className="text-sm text-muted-foreground">
              Save favourite Sri Lankan destinations and access your itineraries anywhere.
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
                <label htmlFor="reg-name" className="text-sm font-medium">
                  Full name
                </label>
                <input
                  id="reg-name"
                  name="display_name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="min-h-11 rounded-xl border border-input bg-background px-3.5 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-email" className="text-sm font-medium">
                  Email address
                </label>
                <input
                  id="reg-email"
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
                <label htmlFor="reg-country" className="text-sm font-medium">
                  Country <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <input
                  id="reg-country"
                  name="country"
                  type="text"
                  autoComplete="country-name"
                  placeholder="e.g. Sri Lanka, Germany, UK"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="min-h-11 rounded-xl border border-input bg-background px-3.5 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-password" className="text-sm font-medium">
                  Password
                </label>
                <input
                  id="reg-password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-describedby="pw-hint"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-11 rounded-xl border border-input bg-background px-3.5 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span id="pw-hint" className="text-xs text-muted-foreground">
                  At least 8 characters.
                </span>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? "Creating account…" : "Create account"}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
