"""Small process-local limiter for abuse-prone endpoints.

For a single OCI VM this limits accidental abuse. A horizontally scaled service should
replace it with a shared store such as Redis.
"""

from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, status


_requests: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_lock = Lock()
_limits = {"auth": (8, 60), "llm": (12, 60), "upload": (8, 60)}


def enforce_rate_limit(identity: str, category: str) -> None:
    limit, window = _limits[category]
    now = time.monotonic()
    key = (identity, category)
    with _lock:
        bucket = _requests[key]
        while bucket and bucket[0] <= now - window:
            bucket.popleft()
        if len(bucket) >= limit:
            retry_after = max(1, int(window - (now - bucket[0])))
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many requests. Please try again shortly.", headers={"Retry-After": str(retry_after)})
        bucket.append(now)
