"""In-memory sliding-window rate limiters for auth, AI, and external-proxy endpoints.

Protects:
- /auth/* against brute-force & credential stuffing
- /chat, /plan, /plan/replan-day, /lens/analyze against Gemini quota drain & abuse
- /weather against Open-Meteo proxy flooding

Includes periodic stale-bucket eviction (`max_buckets`) so memory stays bounded.
"""

from collections import defaultdict, deque
import time

from fastapi import HTTPException, Request


class RateLimiter:
    def __init__(
        self,
        max_requests: int,
        window_seconds: int,
        *,
        detail: str = "Too many requests. Please wait a minute and try again.",
        max_buckets: int = 5000,
    ) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.detail = detail
        self.max_buckets = max_buckets
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        self._hits.clear()

    def _evict_stale(self, cutoff: float) -> None:
        """Drop expired client buckets so the in-memory dict never grows unbounded."""
        stale_keys = [
            key
            for key, bucket in self._hits.items()
            if not bucket or bucket[-1] < cutoff
        ]
        for key in stale_keys:
            self._hits.pop(key, None)

        # Hard cap: if still over max_buckets under heavy distributed spam, evict oldest buckets.
        if len(self._hits) >= self.max_buckets:
            overflow = len(self._hits) - self.max_buckets + 1
            for key in list(self._hits.keys())[:overflow]:
                self._hits.pop(key, None)

    def __call__(self, request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{request.url.path}"
        now = time.monotonic()
        cutoff = now - self.window_seconds

        if len(self._hits) >= self.max_buckets:
            self._evict_stale(cutoff)

        bucket = self._hits[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            raise HTTPException(status_code=429, detail=self.detail)
        bucket.append(now)


# Auth routes: 15 attempts per 60 seconds per IP/endpoint.
auth_rate_limiter = RateLimiter(
    max_requests=15,
    window_seconds=60,
    detail="Too many authentication requests. Please wait a minute and try again.",
)

# Expensive AI routes (/chat, /plan, /plan/replan-day, /lens/analyze): 15 requests/min per IP/endpoint.
ai_rate_limiter = RateLimiter(
    max_requests=15,
    window_seconds=60,
    detail="Too many AI requests. Please wait a moment before trying again.",
)

# Weather proxy route (/weather): 60 requests/min per IP.
weather_rate_limiter = RateLimiter(
    max_requests=60,
    window_seconds=60,
    detail="Too many weather requests. Please try again shortly.",
)


def reset_all_rate_limiters() -> None:
    """Reset all in-memory limiters (used by pytest fixtures)."""
    auth_rate_limiter.reset()
    ai_rate_limiter.reset()
    weather_rate_limiter.reset()
