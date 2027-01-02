"""Pydantic schemas for Sprint E AI Observability dashboard and telemetry."""

from datetime import datetime

from pydantic import BaseModel

from app.schemas.content import ORMModel


class AITraceOut(ORMModel):
    id: int
    endpoint: str
    model: str
    mode: str
    status: str
    latency_ms: int
    input_chars: int
    output_chars: int
    est_input_tokens: int
    est_output_tokens: int
    input_preview: str
    error_message: str | None
    metadata_json: dict
    created_at: datetime


class EndpointMetricOut(BaseModel):
    endpoint: str
    calls: int
    ok_calls: int
    error_calls: int
    avg_latency_ms: int
    total_est_tokens: int


class AIObservabilitySummaryOut(BaseModel):
    total_calls: int
    ok_count: int
    error_count: int
    error_rate_pct: float
    avg_latency_ms: int
    p95_latency_ms: int
    chat_calls: int
    verified_db_hits: int
    verified_db_hit_rate_pct: float
    total_est_tokens: int
    by_endpoint: list[EndpointMetricOut]
    recent_traces: list[AITraceOut]
