"""AI Observability service: resilient trace recording and aggregated metrics calculation.

Design Rule: Observability telemetry MUST NEVER crash or break a traveller's live request.
All trace writes catch DB exceptions safely and log a warning instead of failing the caller.
"""

from collections import defaultdict
import logging
import math

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.observability import AITrace
from app.schemas.observability import (
    AIObservabilitySummaryOut,
    AITraceOut,
    EndpointMetricOut,
)

logger = logging.getLogger(__name__)


def estimate_tokens(chars: int) -> int:
    """Fast heuristic (~4 characters per token) for Gemini/LLM token cost observability."""
    if chars <= 0:
        return 0
    return max(1, math.ceil(chars / 4))


async def record_ai_trace(
    db: AsyncSession,
    *,
    endpoint: str,
    model: str,
    mode: str,
    status: str,
    latency_ms: int,
    input_text: str = "",
    output_text: str = "",
    error_message: str | None = None,
    metadata: dict | None = None,
) -> None:
    """Persist an AI execution trace safely (never raises to caller)."""
    try:
        in_chars = len(input_text)
        out_chars = len(output_text)
        preview = " ".join(input_text.split())[:220]
        trace = AITrace(
            endpoint=endpoint[:40],
            model=model[:80],
            mode=mode[:40],
            status="ok" if status == "ok" else "error",
            latency_ms=max(0, int(latency_ms)),
            input_chars=in_chars,
            output_chars=out_chars,
            est_input_tokens=estimate_tokens(in_chars),
            est_output_tokens=estimate_tokens(out_chars),
            input_preview=preview,
            error_message=error_message[:500] if error_message else None,
            metadata_json=metadata or {},
        )
        db.add(trace)
        await db.commit()
    except Exception as exc:
        logger.warning("Failed to record AI trace (%s): %s", endpoint, type(exc).__name__)
        try:
            await db.rollback()
        except Exception:
            pass


def _percentile(sorted_vals: list[int], pct: float) -> int:
    if not sorted_vals:
        return 0
    idx = min(len(sorted_vals) - 1, max(0, math.ceil((pct / 100.0) * len(sorted_vals)) - 1))
    return sorted_vals[idx]


async def get_observability_summary(
    db: AsyncSession,
    *,
    recent_limit: int = 30,
) -> AIObservabilitySummaryOut:
    """Aggregate AI telemetry KPIs (latency avg/p95, verified DB hit-rate, error rate, token totals)."""
    rows = list(
        await db.scalars(
            select(AITrace).order_by(AITrace.created_at.desc(), AITrace.id.desc()).limit(500)
        )
    )

    total_calls = len(rows)
    ok_count = sum(1 for r in rows if r.status == "ok")
    error_count = total_calls - ok_count
    error_rate_pct = round((error_count / total_calls) * 100.0, 1) if total_calls else 0.0

    latencies = sorted(r.latency_ms for r in rows)
    avg_latency_ms = int(round(sum(latencies) / total_calls)) if total_calls else 0
    p95_latency_ms = _percentile(latencies, 95.0)

    chat_rows = [r for r in rows if r.endpoint == "chat" and r.status == "ok"]
    chat_calls = len(chat_rows)
    verified_db_hits = sum(1 for r in chat_rows if r.mode == "verified_db")
    verified_db_hit_rate_pct = (
        round((verified_db_hits / chat_calls) * 100.0, 1) if chat_calls else 0.0
    )

    total_est_tokens = sum(r.est_input_tokens + r.est_output_tokens for r in rows)

    grouped: dict[str, list[AITrace]] = defaultdict(list)
    for r in rows:
        grouped[r.endpoint].append(r)

    by_endpoint: list[EndpointMetricOut] = []
    for ep, ep_rows in sorted(grouped.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        ep_ok = sum(1 for r in ep_rows if r.status == "ok")
        ep_err = len(ep_rows) - ep_ok
        ep_avg = int(round(sum(r.latency_ms for r in ep_rows) / len(ep_rows)))
        ep_tokens = sum(r.est_input_tokens + r.est_output_tokens for r in ep_rows)
        by_endpoint.append(
            EndpointMetricOut(
                endpoint=ep,
                calls=len(ep_rows),
                ok_calls=ep_ok,
                error_calls=ep_err,
                avg_latency_ms=ep_avg,
                total_est_tokens=ep_tokens,
            )
        )

    recent_traces = [AITraceOut.model_validate(r) for r in rows[:recent_limit]]

    return AIObservabilitySummaryOut(
        total_calls=total_calls,
        ok_count=ok_count,
        error_count=error_count,
        error_rate_pct=error_rate_pct,
        avg_latency_ms=avg_latency_ms,
        p95_latency_ms=p95_latency_ms,
        chat_calls=chat_calls,
        verified_db_hits=verified_db_hits,
        verified_db_hit_rate_pct=verified_db_hit_rate_pct,
        total_est_tokens=total_est_tokens,
        by_endpoint=by_endpoint,
        recent_traces=recent_traces,
    )
