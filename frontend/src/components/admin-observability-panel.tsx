"use client";
// Sprint E — Admin AI Observability & Live MCP Inspector panel.
// Displays live `ai_traces` telemetry KPIs (avg/p95 latency, verified DB hit-rate, error rate,
// estimated token usage, per-endpoint breakdown, recent traces) AND a live JSON-RPC 2.0 MCP tool tester.

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Gauge,
  Loader2,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";

import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  adminGetObservability,
  ApiError,
  callMcpToolHttp,
  getMcpManifest,
  type AIObservabilitySummaryOut,
  type McpManifestOut,
} from "@/lib/api/client";

const TOOL_DEFAULT_ARGS: Record<string, string> = {
  search_sri_lanka_places: '{\n  "q": "surf",\n  "limit": 4\n}',
  get_place_guide: '{\n  "slug": "sigiriya"\n}',
  get_live_weather: '{\n  "latitude": 7.957,\n  "longitude": 80.760\n}',
  find_travel_routes: '{\n  "from_location": "Colombo",\n  "to_location": "Kandy"\n}',
  find_accommodations: '{\n  "town": "Ella",\n  "budget_tier": "medium"\n}',
  estimate_tuktuk_fare: '{\n  "distance_km": 5,\n  "ride_style": "metered",\n  "night_ride": false\n}',
};

export function AdminObservabilityPanel() {
  const { success, error: toastError } = useToast();
  const [summary, setSummary] = useState<AIObservabilitySummaryOut | null>(null);
  const [manifest, setManifest] = useState<McpManifestOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedConfig, setCopiedConfig] = useState(false);

  // Live MCP tool tester state
  const [selectedTool, setSelectedTool] = useState("get_place_guide");
  const [toolArgsText, setToolArgsText] = useState(TOOL_DEFAULT_ARGS.get_place_guide);
  const [runningTool, setRunningTool] = useState(false);
  const [toolOutput, setToolOutput] = useState<string | null>(null);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const [obs, mcp] = await Promise.all([adminGetObservability(30), getMcpManifest()]);
      setSummary(obs);
      setManifest(mcp);
    } catch (err) {
      toastError(
        "Failed to load observability",
        err instanceof ApiError ? err.message : "Could not fetch AI telemetry.",
      );
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  function handleSelectTool(name: string) {
    setSelectedTool(name);
    setToolArgsText(TOOL_DEFAULT_ARGS[name] ?? "{}");
    setToolOutput(null);
  }

  async function handleRunMcpTool() {
    let parsedArgs: Record<string, unknown>;
    try {
      parsedArgs = JSON.parse(toolArgsText);
    } catch {
      toastError("Invalid JSON", "Tool arguments must be valid JSON.");
      return;
    }

    setRunningTool(true);
    try {
      const res = await callMcpToolHttp(selectedTool, parsedArgs);
      if (res.error) {
        setToolOutput(`JSON-RPC Error (${res.error.code}): ${res.error.message}`);
      } else {
        const text = res.result?.content?.[0]?.text ?? JSON.stringify(res.result, null, 2);
        setToolOutput(text);
        success("MCP Tool Executed", `Ran ${selectedTool} over JSON-RPC 2.0 and logged trace.`);
        await loadTelemetry();
      }
    } catch (err) {
      toastError("MCP Call Failed", err instanceof ApiError ? err.message : "Please try again.");
    } finally {
      setRunningTool(false);
    }
  }

  if (loading && !summary) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading AI Observability telemetry &amp; MCP manifest…
        </CardContent>
      </Card>
    );
  }

  const maxEndpointCalls = Math.max(
    1,
    ...(summary?.by_endpoint.map((ep) => ep.calls) ?? [1]),
  );

  return (
    <div className="space-y-6">
      {/* Header + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <Activity className="h-5 w-5 text-primary" />
            AI Observability &amp; MCP Server
          </h2>
          <p className="text-xs text-muted-foreground">
            Live PostgreSQL telemetry from <code>ai_traces</code> + interactive Model Context
            Protocol (JSON-RPC 2.0) inspector.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={loadTelemetry}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Telemetry
        </Button>
      </div>

      {/* 5 Live KPI Cards */}
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total AI &amp; MCP Calls</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-primary">
                {summary.total_calls.toLocaleString()}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {summary.ok_count} ok · {summary.error_count} errors
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Avg / P95 Latency</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {summary.avg_latency_ms} ms
              </p>
              <p className="text-[11px] text-muted-foreground">P95: {summary.p95_latency_ms} ms</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">RAG Verified DB Hit Rate</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {summary.verified_db_hit_rate_pct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                {summary.verified_db_hits}/{summary.chat_calls} chat hits
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Error Rate</p>
              <p
                className={`mt-1 text-2xl font-bold tabular-nums ${
                  summary.error_rate_pct > 5
                    ? "text-red-600 dark:text-red-400"
                    : "text-foreground"
                }`}
              >
                {summary.error_rate_pct}%
              </p>
              <p className="text-[11px] text-muted-foreground">Last 500 traces</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Est. Tokens Processed</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {summary.total_est_tokens.toLocaleString()}
              </p>
              <p className="text-[11px] text-muted-foreground">Input + output heuristic</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Per-Endpoint Breakdown + Recent Traces */}
      {summary && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Gauge className="h-4 w-4 text-primary" />
                Breakdown by AI Endpoint
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {summary.by_endpoint.length === 0 ? (
                <p className="text-muted-foreground">
                  No AI calls logged yet. Test Ask AI, Trip Planner, Translator, or run an MCP tool
                  below!
                </p>
              ) : (
                summary.by_endpoint.map((ep) => {
                  const pct = Math.max(8, Math.round((ep.calls / maxEndpointCalls) * 100));
                  return (
                    <div key={ep.endpoint} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-foreground">
                          {ep.endpoint}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {ep.calls} calls · {ep.avg_latency_ms}ms avg ·{" "}
                          {ep.total_est_tokens.toLocaleString()} tok
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Cpu className="h-4 w-4 text-primary" />
                Recent AI Execution Traces ({summary.recent_traces.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {summary.recent_traces.length === 0 ? (
                <p className="text-xs text-muted-foreground">No traces recorded yet.</p>
              ) : (
                <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1 text-xs">
                  {summary.recent_traces.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl border bg-background/70 p-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {tr.status === "ok" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                          )}
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {tr.endpoint}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {tr.mode}
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">{tr.model}</span>
                        </div>
                        <p className="truncate text-foreground">{tr.input_preview || "—"}</p>
                        {tr.error_message && (
                          <p className="truncate text-[11px] text-red-600 dark:text-red-400">
                            {tr.error_message}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                        <p className="font-semibold text-foreground">{tr.latency_ms}ms</p>
                        <p>~{tr.est_input_tokens + tr.est_output_tokens} tok</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tour Sri MCP Server Inspector & Live Tool Tester */}
      {manifest && (
        <Card className="border-primary/25">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Terminal className="h-5 w-5 text-primary" />
                Tour Sri MCP Server ({manifest.server.name} · v{manifest.server.version})
              </CardTitle>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="default">MCP {manifest.protocol_version}</Badge>
                <Badge variant="secondary">{manifest.tools.length} Tools</Badge>
                <Badge variant="outline">{manifest.resources.length} Resources</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-12">
            {/* Live JSON-RPC 2.0 Tool Tester */}
            <div className="space-y-3 lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Live MCP Tool Tester (POST /api/v1/mcp)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {manifest.tools.map((tool) => (
                  <button
                    key={tool.name}
                    type="button"
                    onClick={() => handleSelectTool(tool.name)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      selectedTool === tool.name
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-muted/50 text-foreground hover:border-primary/50"
                    }`}
                  >
                    {tool.name}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {manifest.tools.find((t) => t.name === selectedTool)?.description}
              </p>

              <textarea
                rows={4}
                value={toolArgsText}
                onChange={(e) => setToolArgsText(e.target.value)}
                className="w-full rounded-xl border border-input bg-background p-3 font-mono text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="gold"
                disabled={runningTool}
                onClick={handleRunMcpTool}
              >
                {runningTool ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Run MCP Tool (JSON-RPC 2.0)
              </Button>

              {toolOutput && (
                <pre className="max-h-60 overflow-auto rounded-xl border bg-[#0f231a] p-3 font-mono text-[11px] text-emerald-100">
                  {toolOutput}
                </pre>
              )}
            </div>

            {/* Client Config Snippet (Claude Desktop / Cursor / Antigravity) */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Connect Claude / Cursor / Antigravity
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        JSON.stringify(manifest.client_config_example, null, 2),
                      );
                      setCopiedConfig(true);
                      success("MCP Config Copied", "Paste into your MCP client config JSON.");
                      window.setTimeout(() => setCopiedConfig(false), 1800);
                    } catch {
                      toastError("Copy failed", "Clipboard blocked.");
                    }
                  }}
                >
                  {copiedConfig ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedConfig ? "Copied" : "Copy JSON"}
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-xl border bg-muted/60 p-3 font-mono text-[11px] text-foreground">
                {JSON.stringify(manifest.client_config_example, null, 2)}
              </pre>
              <div className="rounded-xl border bg-accent/25 p-3 text-xs">
                <p className="font-semibold text-primary">Automated LLM-as-a-Judge Evals CLI</p>
                <p className="mt-1 text-muted-foreground">
                  Run the 10-case Sri Lanka golden eval suite from your terminal:
                </p>
                <code className="mt-1.5 block rounded bg-card px-2 py-1.5 font-mono text-[11px]">
                  docker compose exec -T backend python scripts/eval_ai.py
                </code>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
