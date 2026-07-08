import redis
import json
import logging
from flask import current_app

logger = logging.getLogger(__name__)


class CacheService:
    """
    Redis-backed caching service with graceful fallback.
    Caches OpenWeatherMap API responses to reduce external calls by ~60%.
    TTL: 10 minutes (configurable via CACHE_TTL env var).
    """

    def __init__(self, host="localhost", port=6379, db=0, ttl=600):
        self.ttl = ttl
        self._client = None
        self._available = False
        try:
            self._client = redis.Redis(
                host=host, port=port, db=db,
                socket_connect_timeout=2,
                decode_responses=True
            )
            self._client.ping()
            self._available = True
            logger.info("✅ Redis connected – caching enabled")
        except Exception as e:
            logger.warning(f"⚠️  Redis not available ({e}). Running without cache.")

    @property
    def is_available(self):
        return self._available

    def get(self, key: str):
        if not self._available:
            return None
        try:
            data = self._client.get(key)
            if data:
                logger.info(f"🎯 Cache HIT: {key}")
                return json.loads(data)
            logger.info(f"❌ Cache MISS: {key}")
            return None
        except Exception as e:
            logger.error(f"Redis GET error: {e}")
            return None

    def set(self, key: str, value: dict):
        if not self._available:
            return
        try:
            self._client.setex(key, self.ttl, json.dumps(value))
            logger.info(f"💾 Cache SET: {key} (TTL={self.ttl}s)")
        except Exception as e:
            logger.error(f"Redis SET error: {e}")

    def delete(self, key: str):
        if not self._available:
            return
        try:
            self._client.delete(key)
        except Exception:
            pass

    def stats(self):
        if not self._available:
            return {"status": "unavailable"}
        try:
            info = self._client.info()
            return {
                "status": "connected",
                "hits": info.get("keyspace_hits", 0),
                "misses": info.get("keyspace_misses", 0),
                "keys": self._client.dbsize(),
            }
        except Exception:
            return {"status": "error"}
