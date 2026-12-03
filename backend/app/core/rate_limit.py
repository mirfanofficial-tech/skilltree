import asyncio
import time

from app.core.config import settings
from app.core.errors import RateLimitError

try:
    import redis.asyncio as redis
except ImportError:  # pragma: no cover - redis is a runtime dependency
    redis = None  # type: ignore[assignment]


class RateLimiter:
    """Redis-backed limiter with a safe in-memory fallback for local use/tests."""

    def __init__(self) -> None:
        self._client = None
        self._hits: dict[str, list[float]] = {}
        self._counters: dict[str, tuple[int, float]] = {}
        self._lock = asyncio.Lock()

    async def _redis(self):
        if settings.RATE_LIMIT_BACKEND != "redis" or redis is None:
            return None
        if self._client is None:
            self._client = redis.from_url(settings.REDIS_URL, decode_responses=True)
        return self._client

    async def check(self, key: str, limit: int, window_seconds: int) -> None:
        client = await self._redis()
        now = time.time()
        if client is not None:
            pipe = client.pipeline()
            await pipe.zremrangebyscore(key, 0, now - window_seconds)
            await pipe.zadd(key, {f"{now}-{id(self)}-{key}": now})
            await pipe.expire(key, window_seconds + 1)
            await pipe.zcard(key)
            _, _, _, count = await pipe.execute()
            if int(count) > limit:
                raise RateLimitError()
            return

        async with self._lock:
            hits = [ts for ts in self._hits.get(key, []) if ts > now - window_seconds]
            if len(hits) >= limit:
                raise RateLimitError()
            hits.append(now)
            self._hits[key] = hits

    async def is_locked(self, email: str) -> bool:
        client = await self._redis()
        key = f"login-lock:{email.lower()}"
        if client is not None:
            return bool(await client.exists(key))
        async with self._lock:
            return self._counters.get(key, (0, 0))[1] > time.time()

    async def record_failure(self, email: str) -> int:
        key = f"login-fail:{email.lower()}"
        client = await self._redis()
        if client is not None:
            pipe = client.pipeline()
            await pipe.incr(key)
            await pipe.expire(key, settings.login_window_seconds)
            count, _ = await pipe.execute()
            failures = int(count)
        else:
            async with self._lock:
                current, expires = self._counters.get(key, (0, 0))
                if expires <= time.time():
                    current = 0
                failures = current + 1
                self._counters[key] = (failures, time.time() + settings.login_window_seconds)

        if failures >= settings.LOGIN_RATE_LIMIT:
            await self.lock(email, settings.login_lock_seconds)
            await self.clear_failures(email)
        return failures

    async def lock(self, email: str, seconds: int) -> None:
        key = f"login-lock:{email.lower()}"
        client = await self._redis()
        if client is not None:
            await client.setex(key, seconds, "1")
        else:
            async with self._lock:
                self._counters[key] = (settings.LOGIN_RATE_LIMIT, time.time() + seconds)

    async def clear_failures(self, email: str) -> None:
        key = f"login-fail:{email.lower()}"
        client = await self._redis()
        if client is not None:
            await client.delete(key)
        else:
            async with self._lock:
                self._counters.pop(key, None)

    async def clear_login_state(self, email: str) -> None:
        await self.clear_failures(email)
        key = f"login-lock:{email.lower()}"
        client = await self._redis()
        if client is not None:
            await client.delete(key)
        else:
            async with self._lock:
                self._counters.pop(key, None)


rate_limiter = RateLimiter()
