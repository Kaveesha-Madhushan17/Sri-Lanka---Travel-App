"""Simple in-memory sliding-window rate limiter for auth endpoints.

Protects /auth/login, /auth/register, and /auth/refresh against brute-force
and credential-stuffing attacks without requiring Redis in development.
"""

from collections import defaultdict, deque
import time

from fastapi import HTTPException, Request


class RateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        self._hits.clear()

    def __call__(self, request: Request) -> None:
        # Key by client IP + path so limits apply per caller per endpoint.
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{request.url.path}"
        now = time.monotonic()
        cutoff = now - self.window_seconds

        bucket = self._hits[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many authentication requests. Please wait a minute and try again.",
            )
        bucket.append(now)


# Shared limiter instance for auth routes: 15 attempts per 60 seconds per IP/endpoint.
auth_rate_limiter = RateLimiter(max_requests=15, window_seconds=60)
