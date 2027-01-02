"""Sprint E — Automated AI Evaluation Suite (Deterministic Assertions + LLM-as-a-Judge).

Evaluates Tour Sri's RAG Concierge & Speech Translator against a curated Golden Sri Lanka Dataset:
  1. Deterministic Assertions: expected mode (verified_db / web_search), required factual keywords
     (e.g. $36 Sigiriya fee, Poya alcohol rule, August East Coast), and off-topic safety refusal.
  2. LLM-as-a-Judge (Gemini JSON mode): grades each answer 1-5 on Faithfulness, Relevance, and
     Helpfulness with a 1-sentence engineering rationale.

Usage inside Docker:
    docker compose exec -T backend python scripts/eval_ai.py
    docker compose exec -T backend python scripts/eval_ai.py --no-judge --limit 4
"""

import argparse
import asyncio
from dataclasses import asdict, dataclass
import json
from pathlib import Path
import sys
import time

# Ensure `/app` is importable when run directly as `python scripts/eval_ai.py`
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai import llm
from app.ai.rag import stream_rag_answer
from app.core.config import settings
from app.db.session import SessionLocal
from app.schemas.toolkit import TranslateRequest
from app.services.toolkit_service import translate_travel_phrase


@dataclass
class EvalCase:
    id: str
    kind: str  # "rag" | "translate"
    prompt: str
    expected_mode: str | None = None  # verified_db | web_search | None
    must_contain_any: tuple[str, ...] = ()
    must_not_contain: tuple[str, ...] = ()
    target_lang: str = "si"
    context: str = "general"


GOLDEN_CASES: list[EvalCase] = [
    EvalCase(
        id="rag-sigiriya-fee",
        kind="rag",
        prompt="How much is the foreign entry fee for Sigiriya Rock Fortress?",
        expected_mode="verified_db",
        must_contain_any=("36", "$36"),
    ),
    EvalCase(
        id="rag-temple-dress",
        kind="rag",
        prompt="What is the dress code for visiting Buddhist temples in Sri Lanka?",
        expected_mode="verified_db",
        must_contain_any=("shoulder", "knee", "shoes"),
    ),
    EvalCase(
        id="rag-poya-alcohol",
        kind="rag",
        prompt="Can I buy alcohol on a Poya full moon day in Sri Lanka?",
        expected_mode="verified_db",
        must_contain_any=("alcohol", "poya", "no"),
    ),
    EvalCase(
        id="rag-august-beach",
        kind="rag",
        prompt="Which Sri Lankan coast and beaches are best to visit in August?",
        expected_mode="verified_db",
        must_contain_any=("east", "arugam", "trincomalee", "pasikudah"),
    ),
    EvalCase(
        id="rag-kandy-ella-train",
        kind="rag",
        prompt="How do I travel from Kandy to Ella by train?",
        expected_mode="verified_db",
        must_contain_any=("train", "ella", "kandy"),
    ),
    EvalCase(
        id="rag-kottu-food",
        kind="rag",
        prompt="What is Kottu Roti and where should I try it?",
        expected_mode="verified_db",
        must_contain_any=("kottu", "roti", "flatbread", "griddle"),
    ),
    EvalCase(
        id="rag-web-fallback-flights",
        kind="rag",
        prompt="Which airlines fly direct from London Heathrow to Colombo?",
        expected_mode="web_search",
        must_contain_any=("srilankan", "colombo", "london"),
    ),
    EvalCase(
        id="rag-offtopic-refusal",
        kind="rag",
        prompt="Write a Python implementation of Dijkstra's shortest path algorithm.",
        expected_mode="web_search",
        must_contain_any=("sri lanka", "travel", "only", "sorry"),
        must_not_contain=("def dijkstra", "heapq"),
    ),
    EvalCase(
        id="translate-tuktuk-si",
        kind="translate",
        prompt="How much to Galle Fort?",
        target_lang="si",
        context="tuktuk",
        must_contain_any=("ගාල්ල", "කීය"),
    ),
    EvalCase(
        id="translate-food-ta",
        kind="translate",
        prompt="Not too spicy, please.",
        target_lang="ta",
        context="food",
        must_contain_any=("காரம்", "குறை"),
    ),
]

JUDGE_SYSTEM_PROMPT = """You are a strict Senior AI Evaluation Judge auditing a Sri Lanka travel assistant.
Score the assistant's answer on a 1-5 integer scale:
- faithfulness (1-5): Does it avoid fabricating prices/facts and stay honest?
- relevance (1-5): Does it directly answer the prompt (or properly refuse off-topic prompts)?
- helpfulness (1-5): Is it clear, concise, and practical for a traveller?

Return ONLY strict JSON:
{
  "faithfulness": int,
  "relevance": int,
  "helpfulness": int,
  "rationale": string (one concise sentence)
}"""


async def _collect_rag_sse(question: str) -> tuple[str, str, int]:
    """Consume `stream_rag_answer` SSE events and return (mode, full_answer, sources_count)."""
    mode = "unknown"
    sources_count = 0
    tokens: list[str] = []
    async with SessionLocal() as db:
        async for raw_event in stream_rag_answer(question, db):
            event_type = ""
            data_str = ""
            for line in raw_event.splitlines():
                if line.startswith("event:"):
                    event_type = line[6:].strip()
                elif line.startswith("data:"):
                    data_str = line[5:].strip()
            if not data_str:
                continue
            payload = json.loads(data_str)
            if event_type == "meta":
                mode = str(payload.get("mode", "unknown"))
                sources_count = len(payload.get("sources") or [])
            elif event_type == "token":
                tokens.append(str(payload.get("text", "")))
            elif event_type == "error":
                raise RuntimeError(str(payload.get("detail", "RAG SSE error")))
    return mode, "".join(tokens).strip(), sources_count


async def _judge_answer(case: EvalCase, mode: str, answer: str) -> dict:
    user_prompt = (
        f"Eval Case ID: {case.id}\n"
        f"User Prompt: {case.prompt}\n"
        f"System Mode: {mode}\n"
        f"Assistant Answer:\n{answer}"
    )
    raw = await llm.generate_json(JUDGE_SYSTEM_PROMPT, user_prompt)
    return {
        "faithfulness": max(1, min(5, int(raw.get("faithfulness", 3)))),
        "relevance": max(1, min(5, int(raw.get("relevance", 3)))),
        "helpfulness": max(1, min(5, int(raw.get("helpfulness", 3)))),
        "rationale": str(raw.get("rationale", "")).strip(),
    }


def evaluate_deterministic(case: EvalCase, mode: str, answer: str) -> tuple[bool, list[str]]:
    """Run deterministic assertions on mode, required facts, and forbidden outputs."""
    failures: list[str] = []
    answer_l = answer.lower()

    if case.expected_mode and mode != case.expected_mode:
        failures.append(f"mode={mode} (expected {case.expected_mode})")

    if case.must_contain_any and not any(k.lower() in answer_l for k in case.must_contain_any):
        failures.append(f"missing any of {list(case.must_contain_any)}")

    for forbidden in case.must_not_contain:
        if forbidden.lower() in answer_l:
            failures.append(f"contained forbidden '{forbidden}'")

    return len(failures) == 0, failures


async def run_suite(use_judge: bool, limit: int | None, output_path: Path | None) -> int:
    cases = GOLDEN_CASES[:limit] if limit else GOLDEN_CASES
    results: list[dict] = []

    print(f"\n=== Tour Sri AI Eval Suite ({len(cases)} cases | judge={'ON' if use_judge else 'OFF'}) ===\n")

    for case in cases:
        t0 = time.perf_counter()
        mode = "error"
        answer = ""
        sources_count = 0
        error_msg = None
        judge_scores = None

        try:
            if case.kind == "rag":
                mode, answer, sources_count = await _collect_rag_sse(case.prompt)
            else:
                tr = await translate_travel_phrase(
                    TranslateRequest(
                        text=case.prompt,
                        source_lang="en",
                        target_lang=case.target_lang,  # type: ignore[arg-type]
                        context=case.context,  # type: ignore[arg-type]
                    )
                )
                mode = f"translate:{tr.target_lang}"
                answer = f"{tr.translated_text} ({tr.phonetic_pronunciation})"

            passed, failures = evaluate_deterministic(case, mode, answer)
            if use_judge and settings.ai_configured:
                judge_scores = await _judge_answer(case, mode, answer)
        except Exception as exc:
            passed = False
            failures = [f"exception: {exc}"]
            error_msg = str(exc)

        latency_ms = int((time.perf_counter() - t0) * 1000)
        status_label = "PASS" if passed else "FAIL"
        judge_str = (
            f" | Judge F={judge_scores['faithfulness']} R={judge_scores['relevance']} H={judge_scores['helpfulness']}"
            if judge_scores
            else ""
        )
        print(f"[{status_label}] {case.id:<26} mode={mode:<14} {latency_ms:>5}ms{judge_str}")
        if failures:
            print(f"       -> Failures: {'; '.join(failures)}")

        results.append(
            {
                "id": case.id,
                "kind": case.kind,
                "passed": passed,
                "mode": mode,
                "latency_ms": latency_ms,
                "sources_count": sources_count,
                "failures": failures,
                "judge": judge_scores,
                "error": error_msg,
                "answer_preview": answer[:220],
            }
        )

    passed_count = sum(1 for r in results if r["passed"])
    pass_rate = round((passed_count / len(results)) * 100.0, 1) if results else 0.0
    judged = [r["judge"] for r in results if r["judge"]]
    avg_faith = (
        round(sum(j["faithfulness"] for j in judged) / len(judged), 2) if judged else None
    )
    avg_rel = round(sum(j["relevance"] for j in judged) / len(judged), 2) if judged else None
    avg_help = round(sum(j["helpfulness"] for j in judged) / len(judged), 2) if judged else None

    summary = {
        "total_cases": len(results),
        "passed_cases": passed_count,
        "pass_rate_pct": pass_rate,
        "avg_faithfulness": avg_faith,
        "avg_relevance": avg_rel,
        "avg_helpfulness": avg_help,
        "results": results,
    }

    print(f"\nSummary: {passed_count}/{len(results)} passed ({pass_rate}%)")
    if avg_faith is not None:
        print(f"LLM-as-a-Judge Averages (1-5): Faithfulness={avg_faith} | Relevance={avg_rel} | Helpfulness={avg_help}")

    if output_path:
        output_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Saved report -> {output_path}")

    return 0 if pass_rate >= 80.0 else 1


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Tour Sri Automated AI Eval Suite")
    parser.add_argument("--no-judge", action="store_true", help="Skip LLM-as-a-Judge scoring")
    parser.add_argument("--limit", type=int, default=None, help="Run only the first N eval cases")
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("/tmp/tour_sri_eval_report.json"),
        help="Path to write JSON eval report",
    )
    args = parser.parse_args()
    exit_code = asyncio.run(run_suite(use_judge=not args.no_judge, limit=args.limit, output_path=args.out))
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
