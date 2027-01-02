"use client";
// /admin — Role-protected Admin Dashboard:
//   1. Upload real photos to Cloudinary (replaces placeholder images for places/foods/articles)
//   2. Manage Places, Foods, Articles, and Travel Routes (Create / Toggle / Delete)

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, ImageUp, Plus, Shield, Trash2 } from "lucide-react";

import { AdminObservabilityPanel } from "@/components/admin-observability-panel";
import { useAuth } from "@/components/auth-provider";
import { PageHero } from "@/components/page-hero";
import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  adminCreateArticle,
  adminCreateFood,
  adminCreatePlace,
  adminCreateRoute,
  adminDeleteArticle,
  adminDeleteFood,
  adminDeletePlace,
  adminDeleteRoute,
  adminListPlaces,
  adminUpdatePlace,
  adminUploadImage,
  ApiError,
  getArticles,
  getAuthConfig,
  getCategories,
  getFoods,
  getRegions,
  getRoutes,
  type AdminPlaceOut,
  type ArticleOut,
  type ArticleSection,
  type CategoryOut,
  type FoodOut,
  type ImageOwnerType,
  type RegionOut,
  type TransportMode,
  type TravelRouteOut,
} from "@/lib/api/client";

type Tab = "images" | "places" | "foods" | "articles" | "routes" | "ai";

export default function AdminPage() {
  const { user, loading } = useAuth();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();
  const [tab, setTab] = useState<Tab>("images");

  const [places, setPlaces] = useState<AdminPlaceOut[]>([]);
  const [foods, setFoods] = useState<FoodOut[]>([]);
  const [articles, setArticles] = useState<ArticleOut[]>([]);
  const [routes, setRoutes] = useState<TravelRouteOut[]>([]);
  const [regions, setRegions] = useState<RegionOut[]>([]);
  const [categories, setCategories] = useState<CategoryOut[]>([]);
  const [cloudinaryReady, setCloudinaryReady] = useState<boolean>(false);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Image upload + Before/After comparison state
  const [ownerType, setOwnerType] = useState<ImageOwnerType>("place");
  const [ownerId, setOwnerId] = useState<string>("");
  const [altText, setAltText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [lastComparison, setLastComparison] = useState<{
    ownerKey: string;
    label: string;
    beforeUrl: string | null;
    afterUrl: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Generate & clean up a temporary browser preview URL when the admin selects a local file.
  useEffect(() => {
    if (!file) {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Create forms state
  const [placeForm, setPlaceForm] = useState({
    name: "",
    slug: "",
    region_id: "",
    short_description: "",
    description: "",
    latitude: "7.8731",
    longitude: "80.7718",
    entry_fee_foreign_usd: "",
    entry_fee_local_lkr: "",
    best_time_to_visit: "January to April",
    recommended_duration_hours: "2",
    tags: "",
  });

  const [foodForm, setFoodForm] = useState({
    name: "",
    slug: "",
    description: "",
    spice_level: "3",
    where_to_try: "",
  });

  const [articleForm, setArticleForm] = useState<{
    title: string;
    slug: string;
    section: ArticleSection;
    content: string;
  }>({
    title: "",
    slug: "",
    section: "culture",
    content: "",
  });

  const [routeForm, setRouteForm] = useState<{
    from_location: string;
    to_location: string;
    mode: TransportMode;
    duration_minutes: string;
    approx_cost_lkr: string;
    notes: string;
  }>({
    from_location: "",
    to_location: "",
    mode: "train",
    duration_minutes: "180",
    approx_cost_lkr: "1500",
    notes: "",
  });

  const loadAll = useCallback(async () => {
    try {
      const [p, f, a, r, regs, cats, cfg] = await Promise.all([
        adminListPlaces(),
        getFoods(),
        getArticles(),
        getRoutes(),
        getRegions(),
        getCategories(),
        getAuthConfig(),
      ]);
      setPlaces(p);
      setFoods(f);
      setArticles(a);
      setRoutes(r);
      setRegions(regs);
      setCategories(cats);
      setCloudinaryReady(cfg.cloudinary_enabled);
      if (regs.length > 0) {
        setPlaceForm((prev) => (prev.region_id ? prev : { ...prev, region_id: String(regs[0].id) }));
      }
      if (p.length > 0) {
        setOwnerId((prev) => prev || String(p[0].id));
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to load admin data.");
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") {
      loadAll();
    }
  }, [user, loadAll]);

  function notify(title: string, description?: string) {
    setErrorMsg(null);
    setStatusMsg(description ? `${title} — ${description}` : title);
    toastSuccess(title, description);
  }

  function fail(err: unknown) {
    const msg = err instanceof ApiError ? err.message : "Action failed.";
    setStatusMsg(null);
    setErrorMsg(msg);
    toastError("Action failed", msg);
  }

  // Pick selectable items for the current ownerType in the Image Upload tab
  const ownerOptions =
    ownerType === "place"
      ? places.map((p) => ({ id: p.id, label: p.name, image: p.cover_image_url }))
      : ownerType === "food"
        ? foods.map((f) => ({ id: f.id, label: f.name, image: f.cover_image_url }))
        : articles.map((a) => ({ id: a.id, label: a.title, image: a.cover_image_url }));

  const selectedOwner = ownerOptions.find((o) => String(o.id) === ownerId) ?? ownerOptions[0];
  const currentOwnerKey = selectedOwner ? `${ownerType}:${selectedOwner.id}` : "";
  const activeComparison =
    lastComparison && lastComparison.ownerKey === currentOwnerKey ? lastComparison : null;

  function handleOwnerTypeChange(nextType: ImageOwnerType) {
    setOwnerType(nextType);
    const list =
      nextType === "place" ? places : nextType === "food" ? foods : articles;
    setOwnerId(list[0] ? String(list[0].id) : "");
  }

  async function handleImageUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !selectedOwner) {
      const msg = "Please choose an item and select an image file (JPEG, PNG, or WebP).";
      setErrorMsg(msg);
      toastError("Missing image", msg);
      return;
    }
    const previousUrl = selectedOwner.image ?? null;
    setUploading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const uploaded = await adminUploadImage({
        ownerType,
        ownerId: selectedOwner.id,
        file,
        altText: altText.trim() || selectedOwner.label,
        replaceExisting: true,
      });
      setLastComparison({
        ownerKey: `${ownerType}:${selectedOwner.id}`,
        label: selectedOwner.label,
        beforeUrl: previousUrl,
        afterUrl: uploaded.url,
      });
      setFile(null);
      setAltText("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      await loadAll();
      notify(
        "Photo uploaded successfully!",
        `Replaced image for "${selectedOwner.label}" via Cloudinary.`,
      );
    } catch (err) {
      fail(err);
    } finally {
      setUploading(false);
    }
  }

  async function handleCreatePlace(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminCreatePlace({
        name: placeForm.name,
        slug: placeForm.slug,
        region_id: Number(placeForm.region_id),
        category_ids: categories[0] ? [categories[0].id] : [],
        short_description: placeForm.short_description,
        description: placeForm.description,
        latitude: Number(placeForm.latitude),
        longitude: Number(placeForm.longitude),
        entry_fee_foreign_usd: placeForm.entry_fee_foreign_usd
          ? Number(placeForm.entry_fee_foreign_usd)
          : null,
        entry_fee_local_lkr: placeForm.entry_fee_local_lkr
          ? Number(placeForm.entry_fee_local_lkr)
          : null,
        best_time_to_visit: placeForm.best_time_to_visit,
        recommended_duration_hours: placeForm.recommended_duration_hours
          ? Number(placeForm.recommended_duration_hours)
          : null,
        tips: [],
        tags: placeForm.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        is_published: true,
      });
      setPlaceForm((prev) => ({
        ...prev,
        name: "",
        slug: "",
        short_description: "",
        description: "",
        tags: "",
      }));
      await loadAll();
      notify("New place created.");
    } catch (err) {
      fail(err);
    }
  }

  async function handleCreateFood(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminCreateFood({
        name: foodForm.name,
        slug: foodForm.slug,
        description: foodForm.description,
        spice_level: Number(foodForm.spice_level),
        where_to_try: foodForm.where_to_try,
      });
      setFoodForm({ name: "", slug: "", description: "", spice_level: "3", where_to_try: "" });
      await loadAll();
      notify("New food item created.");
    } catch (err) {
      fail(err);
    }
  }

  async function handleCreateArticle(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminCreateArticle(articleForm);
      setArticleForm({ title: "", slug: "", section: "culture", content: "" });
      await loadAll();
      notify("New article created.");
    } catch (err) {
      fail(err);
    }
  }

  async function handleCreateRoute(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminCreateRoute({
        from_location: routeForm.from_location,
        to_location: routeForm.to_location,
        mode: routeForm.mode,
        duration_minutes: Number(routeForm.duration_minutes),
        approx_cost_lkr: routeForm.approx_cost_lkr ? Number(routeForm.approx_cost_lkr) : null,
        notes: routeForm.notes,
      });
      setRouteForm({
        from_location: "",
        to_location: "",
        mode: "train",
        duration_minutes: "180",
        approx_cost_lkr: "1500",
        notes: "",
      });
      await loadAll();
      notify("New travel route created.");
    } catch (err) {
      fail(err);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-14 text-sm text-muted-foreground">Loading…</div>;
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card>
          <CardContent className="space-y-4 p-8">
            <Shield className="mx-auto h-10 w-10 text-primary" />
            <h1 className="text-2xl font-bold">Admin access required</h1>
            <p className="text-sm text-muted-foreground">
              Sign in with an admin account to manage content and upload real photos to Cloudinary.
            </p>
            <Button asChild>
              <Link href="/login?next=/admin">Go to Login</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "images", label: "Upload Images (Cloudinary)" },
    { key: "places", label: `Places (${places.length})` },
    { key: "foods", label: `Foods (${foods.length})` },
    { key: "articles", label: `Articles (${articles.length})` },
    { key: "routes", label: `Routes (${routes.length})` },
    { key: "ai", label: "AI Observability & MCP" },
  ];

  return (
    <div>
      <PageHero
        eyebrow="Content Studio"
        sinhalaTag="පරිපාලන පුවරුව"
        title="Manage Tour Sri"
        subtitle="Upload real Cloudinary photography and curate verified destinations, dishes, cultural guides, and intercity travel routes."
        stats={[
          `${places.length} Places`,
          `${foods.length} Foods`,
          `${articles.length} Articles`,
          `${routes.length} Routes`,
        ]}
        actions={
          <Badge variant={cloudinaryReady ? "gold" : "outline"} className="px-3 py-1 text-xs">
            Cloudinary: {cloudinaryReady ? "Connected" : "Not configured"}
          </Badge>
        }
      />

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b pb-3">
          {tabs.map((t) => (
            <Button
              key={t.key}
              type="button"
              size="sm"
              variant={tab === t.key ? "default" : "outline"}
              onClick={() => {
                setTab(t.key);
                setStatusMsg(null);
                setErrorMsg(null);
              }}
            >
              {t.label}
            </Button>
          ))}
        </div>

        {statusMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="break-all">{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-900 dark:text-red-200"
          >
            {errorMsg}
          </div>
        )}

      {/* TAB 1: Cloudinary Image Upload */}
      {tab === "images" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <ImageUp className="h-5 w-5 text-primary" />
                Upload Real Photo to Cloudinary
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Replaces the placeholder image for any place, food, or article immediately.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleImageUpload} className="space-y-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="img-type" className="text-sm font-medium">
                    Content type
                  </label>
                  <select
                    id="img-type"
                    value={ownerType}
                    onChange={(e) => handleOwnerTypeChange(e.target.value as ImageOwnerType)}
                    className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="place">Destination (Place)</option>
                    <option value="food">Food Dish</option>
                    <option value="article">Article (Culture / Essentials / Transport)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="img-owner" className="text-sm font-medium">
                    Select item
                  </label>
                  <select
                    id="img-owner"
                    value={selectedOwner ? String(selectedOwner.id) : ""}
                    onChange={(e) => setOwnerId(e.target.value)}
                    className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {ownerOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="img-alt" className="text-sm font-medium">
                    Alt text <span className="font-normal text-muted-foreground">(optional)</span>
                  </label>
                  <input
                    id="img-alt"
                    type="text"
                    placeholder={selectedOwner?.label ?? "Image description"}
                    value={altText}
                    onChange={(e) => setAltText(e.target.value)}
                    className="min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="img-file" className="text-sm font-medium">
                    Choose image file (JPEG, PNG, WebP — max 5 MB)
                  </label>
                  <input
                    ref={fileInputRef}
                    id="img-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="rounded-md border border-input bg-background p-2 text-sm"
                  />
                </div>

                <Button type="submit" disabled={uploading || !cloudinaryReady}>
                  <ImageUp className="h-4 w-4" />
                  {uploading ? "Uploading to Cloudinary…" : "Upload & Replace Image"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Side-by-side Previous vs New/Uploaded Image Comparison */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-lg">
                  Image Comparison: {selectedOwner?.label ?? "None selected"}
                </CardTitle>
                {activeComparison && !localPreviewUrl && (
                  <Badge variant="default">Updated on Cloudinary</Badge>
                )}
                {localPreviewUrl && <Badge variant="secondary">Preview ready</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">
                Compare the previous image with your newly selected or uploaded photo side by side.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {(() => {
                // Case 1: Admin just picked a new local file (before clicking upload)
                // -> Left = Current live image, Right = Local preview ready to upload
                // Case 2: Admin just uploaded a photo for this item
                // -> Left = Previous image (before upload), Right = Newly uploaded Cloudinary image
                // Case 3: Default browsing
                // -> Left = Current live image, Right = Placeholder prompt to pick a file
                const beforeUrl = localPreviewUrl
                  ? (selectedOwner?.image ?? null)
                  : activeComparison
                    ? activeComparison.beforeUrl
                    : (selectedOwner?.image ?? null);

                const afterUrl = localPreviewUrl
                  ? localPreviewUrl
                  : activeComparison
                    ? activeComparison.afterUrl
                    : null;

                const beforeLabel =
                  activeComparison && !localPreviewUrl ? "Previous image (Before)" : "Current image";
                const afterLabel = localPreviewUrl
                  ? "New photo (Ready to upload)"
                  : activeComparison
                    ? "Uploaded photo (After · Live)"
                    : "New photo";

                return (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Before / Current */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {beforeLabel}
                        </span>
                      </div>
                      <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border bg-muted">
                        {beforeUrl ? (
                          <img
                            src={beforeUrl}
                            alt={`Previous image of ${selectedOwner?.label ?? "item"}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted-foreground">
                            No previous image
                          </div>
                        )}
                      </div>
                    </div>

                    {/* After / New preview */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-primary">
                          <ArrowRight className="h-3.5 w-3.5" />
                          {afterLabel}
                        </span>
                      </div>
                      <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border-2 border-dashed border-primary/40 bg-accent/25">
                        {afterUrl ? (
                          <img
                            src={afterUrl}
                            alt={`New image of ${selectedOwner?.label ?? "item"}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-1 p-3 text-center text-xs text-muted-foreground">
                            <ImageUp className="h-5 w-5 text-primary/60" />
                            <span>Select an image on the left to preview before uploading</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {selectedOwner?.image && (
                <p className="break-all rounded-md bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground">Active URL:</span>{" "}
                  {selectedOwner.image}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Places */}
      {tab === "places" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Plus className="h-4 w-4 text-primary" /> Add new place
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreatePlace} className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Name (e.g. Pigeon Island)"
                  value={placeForm.name}
                  onChange={(e) => setPlaceForm({ ...placeForm, name: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Slug (e.g. pigeon-island)"
                  value={placeForm.slug}
                  onChange={(e) => setPlaceForm({ ...placeForm, slug: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <select
                  value={placeForm.region_id}
                  onChange={(e) => setPlaceForm({ ...placeForm, region_id: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                >
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Best time to visit"
                  value={placeForm.best_time_to_visit}
                  onChange={(e) =>
                    setPlaceForm({ ...placeForm, best_time_to_visit: e.target.value })
                  }
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Latitude"
                  value={placeForm.latitude}
                  onChange={(e) => setPlaceForm({ ...placeForm, latitude: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Longitude"
                  value={placeForm.longitude}
                  onChange={(e) => setPlaceForm({ ...placeForm, longitude: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Short description"
                  value={placeForm.short_description}
                  onChange={(e) =>
                    setPlaceForm({ ...placeForm, short_description: e.target.value })
                  }
                  className="rounded-md border px-3 py-2 text-sm sm:col-span-2"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Full description"
                  value={placeForm.description}
                  onChange={(e) => setPlaceForm({ ...placeForm, description: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  placeholder="Tags (comma-separated, e.g. reef, snorkelling)"
                  value={placeForm.tags}
                  onChange={(e) => setPlaceForm({ ...placeForm, tags: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm sm:col-span-2"
                />
                <div className="sm:col-span-2">
                  <Button type="submit" size="sm">
                    Create place
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {places.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-medium">{p.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">/{p.slug}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await adminUpdatePlace(p.id, { is_published: !p.is_published });
                        await loadAll();
                        toastInfo(
                          p.is_published ? "Moved to Draft" : "Place Published",
                          `${p.name} is now ${p.is_published ? "hidden from public" : "live"}.`,
                        );
                      } catch (err) {
                        fail(err);
                      }
                    }}
                  >
                    {p.is_published ? "Published" : "Draft"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-red-700"
                    onClick={async () => {
                      try {
                        await adminDeletePlace(p.id);
                        await loadAll();
                        notify("Place deleted", `${p.name} was removed.`);
                      } catch (err) {
                        fail(err);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Foods */}
      {tab === "foods" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add new food</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateFood} className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Dish name"
                  value={foodForm.name}
                  onChange={(e) => setFoodForm({ ...foodForm, name: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Slug (e.g. watalappan)"
                  value={foodForm.slug}
                  onChange={(e) => setFoodForm({ ...foodForm, slug: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  type="number"
                  min={1}
                  max={5}
                  placeholder="Spice level (1-5)"
                  value={foodForm.spice_level}
                  onChange={(e) => setFoodForm({ ...foodForm, spice_level: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Where to try"
                  value={foodForm.where_to_try}
                  onChange={(e) => setFoodForm({ ...foodForm, where_to_try: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <textarea
                  required
                  rows={2}
                  placeholder="Description"
                  value={foodForm.description}
                  onChange={(e) => setFoodForm({ ...foodForm, description: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm sm:col-span-2"
                />
                <div>
                  <Button type="submit" size="sm">
                    Create food
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {foods.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-sm"
              >
                <span>
                  <strong>{f.name}</strong> · Spice {f.spice_level}/5
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-red-700"
                  onClick={async () => {
                    try {
                      await adminDeleteFood(f.id);
                      await loadAll();
                      notify("Food deleted", `${f.name} was removed.`);
                    } catch (err) {
                      fail(err);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Articles */}
      {tab === "articles" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add new article</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateArticle} className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  placeholder="Title"
                  value={articleForm.title}
                  onChange={(e) => setArticleForm({ ...articleForm, title: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Slug"
                  value={articleForm.slug}
                  onChange={(e) => setArticleForm({ ...articleForm, slug: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <select
                  value={articleForm.section}
                  onChange={(e) =>
                    setArticleForm({ ...articleForm, section: e.target.value as ArticleSection })
                  }
                  className="rounded-md border px-3 py-2 text-sm"
                >
                  <option value="culture">culture</option>
                  <option value="essentials">essentials</option>
                  <option value="getting-around">getting-around</option>
                </select>
                <textarea
                  required
                  rows={4}
                  placeholder="Markdown content..."
                  value={articleForm.content}
                  onChange={(e) => setArticleForm({ ...articleForm, content: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm sm:col-span-3"
                />
                <div>
                  <Button type="submit" size="sm">
                    Create article
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {articles.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-sm"
              >
                <span>
                  <strong>{a.title}</strong>{" "}
                  <Badge variant="secondary" className="ml-2">
                    {a.section}
                  </Badge>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-red-700"
                  onClick={async () => {
                    try {
                      await adminDeleteArticle(a.id);
                      await loadAll();
                      notify("Article deleted", `${a.title} was removed.`);
                    } catch (err) {
                      fail(err);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Travel Routes */}
      {tab === "routes" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add new travel route</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateRoute} className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  placeholder="From (e.g. Galle)"
                  value={routeForm.from_location}
                  onChange={(e) => setRouteForm({ ...routeForm, from_location: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="To (e.g. Mirissa)"
                  value={routeForm.to_location}
                  onChange={(e) => setRouteForm({ ...routeForm, to_location: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <select
                  value={routeForm.mode}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, mode: e.target.value as TransportMode })
                  }
                  className="rounded-md border px-3 py-2 text-sm"
                >
                  <option value="train">train</option>
                  <option value="bus">bus</option>
                  <option value="tuk">tuk</option>
                  <option value="car">car</option>
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  placeholder="Duration (minutes)"
                  value={routeForm.duration_minutes}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, duration_minutes: e.target.value })
                  }
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Approx cost (LKR)"
                  value={routeForm.approx_cost_lkr}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, approx_cost_lkr: e.target.value })
                  }
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <input
                  placeholder="Notes"
                  value={routeForm.notes}
                  onChange={(e) => setRouteForm({ ...routeForm, notes: e.target.value })}
                  className="rounded-md border px-3 py-2 text-sm"
                />
                <div>
                  <Button type="submit" size="sm">
                    Create route
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {routes.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-sm"
              >
                <span>
                  <strong>
                    {r.from_location} → {r.to_location}
                  </strong>{" "}
                  ({r.mode}) · {r.duration_minutes}m ·{" "}
                  {r.approx_cost_lkr ? `LKR ${r.approx_cost_lkr.toLocaleString()}` : "Varies"}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-red-700"
                  onClick={async () => {
                    try {
                      await adminDeleteRoute(r.id);
                      await loadAll();
                      notify("Route deleted", `${r.from_location} → ${r.to_location} removed.`);
                    } catch (err) {
                      fail(err);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* TAB 6: Sprint E — AI Observability & Live MCP Server */}
      {tab === "ai" && <AdminObservabilityPanel />}
      </div>
    </div>
  );
}
