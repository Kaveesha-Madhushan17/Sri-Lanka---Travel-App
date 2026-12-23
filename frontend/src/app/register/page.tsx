"use client";
// /register — Create a new traveller account (password hashed with Argon2id on the backend).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl text-primary">Create your account</CardTitle>
          <p className="text-sm text-muted-foreground">
            Save favourite Sri Lankan destinations and access your itineraries anywhere.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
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
                className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
