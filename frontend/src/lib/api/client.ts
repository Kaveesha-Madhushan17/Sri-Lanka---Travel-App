/**
 * Typed API client backed by types generated from FastAPI's OpenAPI schema
 * (`npm run generate:types` -> `src/types/api.d.ts`).
 *
 * - Browser requests use `NEXT_PUBLIC_API_URL` (`http://localhost:8000`) and
 *   include `credentials: "include"` so httpOnly JWT cookies are sent & stored.
 * - Server Component requests inside Docker use `INTERNAL_API_URL` (`http://backend:8000`).
 */

import type { components, operations } from "@/types/api";

export type HealthResponse = components["schemas"]["HealthResponse"];
export type CategoryOut = components["schemas"]["CategoryOut"];
export type RegionBrief = components["schemas"]["RegionBrief"];
export type RegionOut = components["schemas"]["RegionOut"];
export type ImageOut = components["schemas"]["ImageOut"];
export type PlaceSummary = components["schemas"]["PlaceSummary"];
export type PlaceDetail = components["schemas"]["PlaceDetail"];
export type PlaceList = components["schemas"]["PlaceList"];
export type FoodOut = components["schemas"]["FoodOut"];
export type TravelRouteOut = components["schemas"]["TravelRouteOut"];
export type ArticleOut = components["schemas"]["ArticleOut"];
export type WeatherOut = components["schemas"]["WeatherOut"];
export type UserOut = components["schemas"]["UserOut"];
export type AuthConfigOut = components["schemas"]["AuthConfigOut"];
export type AdminPlaceOut = components["schemas"]["AdminPlaceOut"];
export type UploadedImageOut = components["schemas"]["UploadedImageOut"];
export type PlaceCreateIn = components["schemas"]["PlaceCreateIn"];
export type PlaceUpdateIn = components["schemas"]["PlaceUpdateIn"];
export type FoodCreateIn = components["schemas"]["FoodCreateIn"];
export type FoodUpdateIn = components["schemas"]["FoodUpdateIn"];
export type ArticleCreateIn = components["schemas"]["ArticleCreateIn"];
export type ArticleUpdateIn = components["schemas"]["ArticleUpdateIn"];
export type RouteCreateIn = components["schemas"]["RouteCreateIn"];
export type RouteUpdateIn = components["schemas"]["RouteUpdateIn"];
export type ChatStatusOut = components["schemas"]["ChatStatusOut"];
export type AccommodationOut = components["schemas"]["AccommodationOut"];
export type BudgetTier = "low" | "medium" | "luxury";
export type TripPlanRequest = components["schemas"]["TripPlanRequest"];
export type TripPlanResponse = components["schemas"]["TripPlanResponse"];
export type ItineraryDay = components["schemas"]["ItineraryDay"];
export type BudgetBreakdown = components["schemas"]["BudgetBreakdown"];
export type AgentTraceStep = components["schemas"]["AgentTraceStep"];
export type SavedItineraryOut = components["schemas"]["SavedItineraryOut"];

export type ChatSource = {
  title: string;
  url: string;
  source_type: string;
  score: number | null;
  external: boolean;
};

export type ChatMeta = {
  mode: "verified_db" | "web_search" | "no_data";
  vector_store: string;
  sources: ChatSource[];
};

export type PlacesQuery = NonNullable<
  operations["list_places_api_v1_places_get"]["parameters"]["query"]
>;
export type ArticleSection = "culture" | "essentials" | "getting-around";
export type TransportMode = "train" | "bus" | "tuk" | "car";
export type ImageOwnerType = "place" | "food" | "article";

export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function getBaseUrl(): string {
  if (typeof window === "undefined") {
    return process.env.INTERNAL_API_URL ?? PUBLIC_API_URL;
  }
  return PUBLIC_API_URL;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Deduplicate concurrent refresh calls so refresh-token rotation never races
// when several requests receive 401 at the same moment.
let pendingRefresh: Promise<boolean> | null = null;

async function trySilentRefresh(): Promise<boolean> {
  if (!pendingRefresh) {
    pendingRefresh = fetch(`${PUBLIC_API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        pendingRefresh = null;
      });
  }
  return pendingRefresh;
}

const NO_REFRESH_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
]);

async function apiFetch<T>(path: string, init?: RequestInit, allowRetry = true): Promise<T> {
  const res = await fetch(`${getBaseUrl()}${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
  });

  // If the 15-minute access_token cookie expired while the user was active,
  // silently rotate tokens via /api/v1/auth/refresh and retry once.
  if (
    res.status === 401 &&
    allowRetry &&
    typeof window !== "undefined" &&
    !NO_REFRESH_PATHS.has(path)
  ) {
    const refreshed = await trySilentRefresh();
    if (refreshed) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!res.ok) {
    let detail = `API ${path} failed with status ${res.status}`;
    try {
      const errBody = (await res.json()) as { detail?: string | { msg?: string }[] };
      if (typeof errBody.detail === "string") {
        detail = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail[0]?.msg) {
        detail = errBody.detail[0].msg;
      }
    } catch {
      // keep default detail
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

function jsonRequest(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}

// --- Public content ---

export function getHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/api/v1/health");
}

export function getPlaces(params?: PlacesQuery): Promise<PlaceList> {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (params?.category) search.set("category", params.category);
  if (params?.region) search.set("region", params.region);
  if (params?.month !== undefined && params?.month !== null) {
    search.set("month", String(params.month));
  }
  if (params?.limit !== undefined) search.set("limit", String(params.limit));
  if (params?.offset !== undefined) search.set("offset", String(params.offset));
  const qs = search.toString();
  return apiFetch<PlaceList>(`/api/v1/places${qs ? `?${qs}` : ""}`);
}

export async function getPlaceBySlug(slug: string): Promise<PlaceDetail | null> {
  try {
    return await apiFetch<PlaceDetail>(`/api/v1/places/${encodeURIComponent(slug)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export function getRegions(): Promise<RegionOut[]> {
  return apiFetch<RegionOut[]>("/api/v1/regions");
}

export function getCategories(): Promise<CategoryOut[]> {
  return apiFetch<CategoryOut[]>("/api/v1/categories");
}

export function getFoods(): Promise<FoodOut[]> {
  return apiFetch<FoodOut[]>("/api/v1/foods");
}

export function getArticles(section?: ArticleSection): Promise<ArticleOut[]> {
  const qs = section ? `?section=${encodeURIComponent(section)}` : "";
  return apiFetch<ArticleOut[]>(`/api/v1/articles${qs}`);
}

export function getRoutes(params?: {
  mode?: TransportMode;
  from_location?: string;
  to_location?: string;
}): Promise<TravelRouteOut[]> {
  const search = new URLSearchParams();
  if (params?.mode) search.set("mode", params.mode);
  if (params?.from_location) search.set("from_location", params.from_location);
  if (params?.to_location) search.set("to_location", params.to_location);
  const qs = search.toString();
  return apiFetch<TravelRouteOut[]>(`/api/v1/routes${qs ? `?${qs}` : ""}`);
}

export function getWeather(lat: number, lng: number): Promise<WeatherOut> {
  return apiFetch<WeatherOut>(`/api/v1/weather?lat=${lat}&lng=${lng}`);
}

// --- Auth ---

export function getAuthConfig(): Promise<AuthConfigOut> {
  return apiFetch<AuthConfigOut>("/api/v1/auth/config");
}

export function getMe(): Promise<UserOut> {
  return apiFetch<UserOut>("/api/v1/auth/me");
}

export function registerUser(input: {
  email: string;
  password: string;
  display_name: string;
  country?: string;
}): Promise<UserOut> {
  return apiFetch<UserOut>("/api/v1/auth/register", jsonRequest("POST", input));
}

export function loginUser(input: { email: string; password: string }): Promise<UserOut> {
  return apiFetch<UserOut>("/api/v1/auth/login", jsonRequest("POST", input));
}

export function refreshSession(): Promise<UserOut> {
  return apiFetch<UserOut>("/api/v1/auth/refresh", { method: "POST" });
}

export function logoutUser(): Promise<{ status: string }> {
  return apiFetch<{ status: string }>("/api/v1/auth/logout", { method: "POST" });
}

export function getGoogleLoginUrl(): string {
  return `${PUBLIC_API_URL}/api/v1/auth/google`;
}

// --- Favourites ---

export function getFavourites(): Promise<PlaceSummary[]> {
  return apiFetch<PlaceSummary[]>("/api/v1/favourites");
}

export function addFavourite(placeId: number): Promise<{ status: string; place_id: number }> {
  return apiFetch(`/api/v1/favourites/${placeId}`, { method: "POST" });
}

export function removeFavourite(placeId: number): Promise<{ status: string; place_id: number }> {
  return apiFetch(`/api/v1/favourites/${placeId}`, { method: "DELETE" });
}

// --- Admin CRUD & Image Upload ---

export function adminListPlaces(): Promise<AdminPlaceOut[]> {
  return apiFetch<AdminPlaceOut[]>("/api/v1/admin/places");
}

export function adminCreatePlace(body: PlaceCreateIn): Promise<AdminPlaceOut> {
  return apiFetch<AdminPlaceOut>("/api/v1/admin/places", jsonRequest("POST", body));
}

export function adminUpdatePlace(id: number, body: PlaceUpdateIn): Promise<AdminPlaceOut> {
  return apiFetch<AdminPlaceOut>(`/api/v1/admin/places/${id}`, jsonRequest("PATCH", body));
}

export function adminDeletePlace(id: number): Promise<{ status: string; id: number }> {
  return apiFetch(`/api/v1/admin/places/${id}`, { method: "DELETE" });
}

export function adminCreateFood(body: FoodCreateIn): Promise<FoodOut> {
  return apiFetch<FoodOut>("/api/v1/admin/foods", jsonRequest("POST", body));
}

export function adminUpdateFood(id: number, body: FoodUpdateIn): Promise<FoodOut> {
  return apiFetch<FoodOut>(`/api/v1/admin/foods/${id}`, jsonRequest("PATCH", body));
}

export function adminDeleteFood(id: number): Promise<{ status: string; id: number }> {
  return apiFetch(`/api/v1/admin/foods/${id}`, { method: "DELETE" });
}

export function adminCreateArticle(body: ArticleCreateIn): Promise<ArticleOut> {
  return apiFetch<ArticleOut>("/api/v1/admin/articles", jsonRequest("POST", body));
}

export function adminUpdateArticle(id: number, body: ArticleUpdateIn): Promise<ArticleOut> {
  return apiFetch<ArticleOut>(`/api/v1/admin/articles/${id}`, jsonRequest("PATCH", body));
}

export function adminDeleteArticle(id: number): Promise<{ status: string; id: number }> {
  return apiFetch(`/api/v1/admin/articles/${id}`, { method: "DELETE" });
}

export function adminCreateRoute(body: RouteCreateIn): Promise<TravelRouteOut> {
  return apiFetch<TravelRouteOut>("/api/v1/admin/routes", jsonRequest("POST", body));
}

export function adminUpdateRoute(id: number, body: RouteUpdateIn): Promise<TravelRouteOut> {
  return apiFetch<TravelRouteOut>(`/api/v1/admin/routes/${id}`, jsonRequest("PATCH", body));
}

export function adminDeleteRoute(id: number): Promise<{ status: string; id: number }> {
  return apiFetch(`/api/v1/admin/routes/${id}`, { method: "DELETE" });
}

export function adminUploadImage(params: {
  ownerType: ImageOwnerType;
  ownerId: number;
  file: File;
  altText?: string;
  replaceExisting?: boolean;
}): Promise<UploadedImageOut> {
  const form = new FormData();
  form.append("owner_type", params.ownerType);
  form.append("owner_id", String(params.ownerId));
  form.append("alt_text", params.altText ?? "");
  form.append("replace_existing", String(params.replaceExisting ?? true));
  form.append("file", params.file);
  return apiFetch<UploadedImageOut>("/api/v1/admin/images", {
    method: "POST",
    body: form,
  });
}

// --- AI Concierge (Phase 5 RAG + SSE Streaming) ---

export function getChatStatus(): Promise<ChatStatusOut> {
  return apiFetch<ChatStatusOut>("/api/v1/chat/status");
}

export async function streamChatAnswer(
  question: string,
  options: {
    vectorStore?: "pgvector" | "pinecone";
    signal?: AbortSignal;
    onMeta: (meta: ChatMeta) => void;
    onToken: (text: string) => void;
    onError: (detail: string) => void;
    onDone: () => void;
  },
): Promise<void> {
  const res = await fetch(`${PUBLIC_API_URL}/api/v1/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    signal: options.signal,
    body: JSON.stringify({
      question,
      vector_store: options.vectorStore,
    }),
  });

  if (!res.ok || !res.body) {
    options.onError(`Chat request failed (HTTP ${res.status}).`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processBlock = (block: string) => {
    let eventName = "";
    let dataStr = "";
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
    }
    if (!eventName || !dataStr) return;
    try {
      const parsed = JSON.parse(dataStr);
      if (eventName === "meta") options.onMeta(parsed as ChatMeta);
      else if (eventName === "token" && typeof parsed.text === "string") options.onToken(parsed.text);
      else if (eventName === "error") options.onError(parsed.detail ?? "AI error occurred.");
      else if (eventName === "done") options.onDone();
    } catch {
      // ignore partial/malformed frame
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      if (block.trim()) processBlock(block);
    }
  }
  if (buffer.trim()) processBlock(buffer);
}

// --- Phase 6: Accommodations, Multi-Agent Trip Planner & Saved Itineraries ---

export function getAccommodations(params?: {
  region?: string;
  budget_tier?: BudgetTier;
  town?: string;
}): Promise<AccommodationOut[]> {
  const search = new URLSearchParams();
  if (params?.region) search.set("region", params.region);
  if (params?.budget_tier) search.set("budget_tier", params.budget_tier);
  if (params?.town) search.set("town", params.town);
  const qs = search.toString();
  return apiFetch<AccommodationOut[]>(`/api/v1/accommodations${qs ? `?${qs}` : ""}`);
}

export function generateTripPlan(body: TripPlanRequest): Promise<TripPlanResponse> {
  return apiFetch<TripPlanResponse>("/api/v1/plan", jsonRequest("POST", body));
}

export function getMyItineraries(): Promise<SavedItineraryOut[]> {
  return apiFetch<SavedItineraryOut[]>("/api/v1/itineraries");
}

export function saveItinerary(input: {
  title: string;
  preferences: TripPlanRequest;
  plan: TripPlanResponse;
}): Promise<SavedItineraryOut> {
  return apiFetch<SavedItineraryOut>("/api/v1/itineraries", jsonRequest("POST", input));
}

export function deleteItinerary(id: number): Promise<{ status: string; id: number }> {
  return apiFetch(`/api/v1/itineraries/${id}`, { method: "DELETE" });
}

// --- Sprint C: Event-Driven Single-Day Re-Planner, Weather Guardian & Public Sharing ---

export type DayWeatherAlert = {
  day: number;
  base_town: string;
  region_name: string;
  available: boolean;
  temperature_c: number | null;
  condition: string | null;
  rain_risk: boolean;
  alert_message: string;
  recommended_action: string | null;
};

export type ItineraryWeatherCheckOut = {
  itinerary_id: number;
  checked_days: number;
  rain_alert_count: number;
  days: DayWeatherAlert[];
};

export type SharedItineraryOut = {
  title: string;
  days: number;
  share_token: string;
  created_at: string;
  owner_name: string;
  plan: TripPlanResponse;
};

export function replanTripDay(body: {
  plan: TripPlanResponse;
  day_number: number;
  reason: string;
}): Promise<TripPlanResponse> {
  return apiFetch<TripPlanResponse>("/api/v1/plan/replan-day", jsonRequest("POST", body));
}

export function updateItinerary(
  id: number,
  body: { title?: string; plan: TripPlanResponse },
): Promise<SavedItineraryOut> {
  return apiFetch<SavedItineraryOut>(`/api/v1/itineraries/${id}`, jsonRequest("PUT", body));
}

export function getItineraryWeatherAlerts(id: number): Promise<ItineraryWeatherCheckOut> {
  return apiFetch<ItineraryWeatherCheckOut>(`/api/v1/itineraries/${id}/weather-alerts`);
}

export async function getSharedItinerary(shareToken: string): Promise<SharedItineraryOut | null> {
  try {
    return await apiFetch<SharedItineraryOut>(
      `/api/v1/itineraries/shared/${encodeURIComponent(shareToken)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

// --- Sprint B: AI Photo Lens (Gemini Multimodal Vision + DB Grounding) ---

export type LensMode = "auto" | "landmark" | "food" | "signboard" | "wildlife";
export type LensCategory =
  | "landmark"
  | "food"
  | "signboard"
  | "wildlife"
  | "culture"
  | "nature"
  | "other";
export type LensConfidence = "high" | "medium" | "low";

export type MatchedPlaceInfo = {
  slug: string;
  name: string;
  region_name: string;
  entry_fee_foreign_usd: number | null;
  entry_fee_local_lkr: number | null;
  best_time_to_visit: string;
  recommended_duration_hours: number | null;
  cover_image_url: string | null;
  url: string;
};

export type MatchedFoodInfo = {
  slug: string;
  name: string;
  spice_level: number;
  where_to_try: string;
  cover_image_url: string | null;
  url: string;
};

export type LensAnalysisOut = {
  is_sri_lanka_related: boolean;
  category: LensCategory;
  title: string;
  sinhala_name: string | null;
  confidence: LensConfidence;
  summary: string;
  cultural_context: string;
  practical_tips: string[];
  translated_text: string | null;
  matched_place: MatchedPlaceInfo | null;
  matched_food: MatchedFoodInfo | null;
  model: string;
};

export type LensStatusOut = {
  ai_configured: boolean;
  model: string;
  max_file_mb: number;
  supported_types: string[];
};

export function getLensStatus(): Promise<LensStatusOut> {
  return apiFetch<LensStatusOut>("/api/v1/lens/status");
}

export async function analyzeLensPhoto(params: {
  file: File;
  mode?: LensMode;
  question?: string;
}): Promise<LensAnalysisOut> {
  const form = new FormData();
  form.append("file", params.file);
  form.append("mode", params.mode ?? "auto");
  if (params.question && params.question.trim()) {
    form.append("question", params.question.trim());
  }

  const res = await fetch(`${PUBLIC_API_URL}/api/v1/lens/analyze`, {
    method: "POST",
    credentials: "include",
    body: form,
  });
  if (!res.ok) {
    let message = `Photo analysis failed (${res.status})`;
    try {
      const err = (await res.json()) as { detail?: string };
      if (err.detail) message = err.detail;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as LensAnalysisOut;
}

// --- Sprint D: Smart Toolkit (Live Currency Rates & AI Speech Translator) ---

export type SupportedCurrency = "USD" | "LKR" | "EUR" | "GBP";
export type TranslateSourceLang = "auto" | "en" | "si" | "ta";
export type TranslateTargetLang = "en" | "si" | "ta";
export type TranslateContext =
  | "general"
  | "tuktuk"
  | "food"
  | "temple"
  | "shopping"
  | "emergency";

export type ExchangeRatesOut = {
  base: "USD";
  rates: Record<string, number>;
  source: "live_api" | "fallback";
  cached: boolean;
  fetched_at: string;
};

export type TranslateRequest = {
  text: string;
  source_lang?: TranslateSourceLang;
  target_lang: TranslateTargetLang;
  context?: TranslateContext;
};

export type TranslateResponse = {
  source_lang_detected: string;
  target_lang: TranslateTargetLang;
  original_text: string;
  translated_text: string;
  phonetic_pronunciation: string;
  polite_form: string | null;
  cultural_note: string;
  speech_locale: string;
  model: string;
};

export function getExchangeRates(): Promise<ExchangeRatesOut> {
  return apiFetch<ExchangeRatesOut>("/api/v1/toolkit/rates");
}

export function translateTravelPhrase(body: TranslateRequest): Promise<TranslateResponse> {
  return apiFetch<TranslateResponse>("/api/v1/toolkit/translate", jsonRequest("POST", body));
}

// --- Sprint E: AI Observability & Model Context Protocol (MCP) ---

export type AITraceOut = {
  id: number;
  endpoint: string;
  model: string;
  mode: string;
  status: string;
  latency_ms: number;
  input_chars: number;
  output_chars: number;
  est_input_tokens: number;
  est_output_tokens: number;
  input_preview: string;
  error_message: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
};

export type EndpointMetricOut = {
  endpoint: string;
  calls: number;
  ok_calls: number;
  error_calls: number;
  avg_latency_ms: number;
  total_est_tokens: number;
};

export type AIObservabilitySummaryOut = {
  total_calls: number;
  ok_count: number;
  error_count: number;
  error_rate_pct: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  chat_calls: number;
  verified_db_hits: number;
  verified_db_hit_rate_pct: number;
  total_est_tokens: number;
  by_endpoint: EndpointMetricOut[];
  recent_traces: AITraceOut[];
};

export type McpToolSpec = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

export type McpManifestOut = {
  protocol_version: string;
  server: { name: string; version: string; description: string };
  transports: { stdio: string; http_jsonrpc: string };
  tools: McpToolSpec[];
  resources: { uri: string; name: string; description: string; mimeType: string }[];
  client_config_example: Record<string, unknown>;
};

export function adminGetObservability(limit = 30): Promise<AIObservabilitySummaryOut> {
  return apiFetch<AIObservabilitySummaryOut>(`/api/v1/admin/observability?limit=${limit}`);
}

export function getMcpManifest(): Promise<McpManifestOut> {
  return apiFetch<McpManifestOut>("/api/v1/mcp/manifest");
}

export function callMcpToolHttp(
  toolName: string,
  args: Record<string, unknown>,
): Promise<{
  jsonrpc: string;
  id: number;
  result?: { content: { type: string; text: string }[]; isError?: boolean };
  error?: { code: number; message: string };
}> {
  return apiFetch("/api/v1/mcp", jsonRequest("POST", {
    jsonrpc: "2.0",
    id: Date.now(),
    method: "tools/call",
    params: { name: toolName, arguments: args },
  }));
}
