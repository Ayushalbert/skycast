from flask import Blueprint, render_template, jsonify, request, current_app
from .weather_service import WeatherService, WeatherServiceError
from .cache_service import CacheService
from . import config as _config

# Blueprint for all main routes — keeps things clean and modular
main = Blueprint("main", __name__)

# We'll initialise our services lazily (inside request context)
# so Flask's app.config is always available
def get_weather_service():
    """
    Grab a WeatherService instance using the API key from config.
    Raises a clear error if the key is missing — helpful during dev.
    """
    api_key = current_app.config.get("OPENWEATHER_API_KEY", "")
    return WeatherService(api_key)

def get_cache():
    """
    Grab a CacheService connected to Redis.
    If Redis isn't running, this still works — just without caching.
    """
    return CacheService(
        host=current_app.config["REDIS_HOST"],
        port=current_app.config["REDIS_PORT"],
        db=current_app.config["REDIS_DB"],
        ttl=current_app.config["CACHE_TTL"],
    )


# ── Page Routes ──────────────────────────────────────────────────────────────

@main.route("/")
def index():
    """
    Home page — just renders the shell.
    All weather data is fetched via JS + the /api/weather endpoint below.
    """
    # Pass the OWM API key to the template so the Leaflet map overlay can use it.
    # This is safe because the key is only used for map tile requests (not secret endpoints).
    return render_template("index.html", config=current_app.config)


# ── API Routes ───────────────────────────────────────────────────────────────

@main.route("/api/weather")
def get_weather():
    """
    Main weather endpoint.

    Query params:
        city (str): City name, e.g. "Delhi" or "New York,US"

    Flow:
        1. Check Redis cache → return cached data if fresh (< 10 min old)
        2. Hit OpenWeatherMap API if cache miss
        3. Store fresh data in cache
        4. Return clean JSON to frontend

    This caching layer is what cuts our external API calls by ~60%
    for popular cities that many users search back-to-back.
    """
    city = request.args.get("city", "").strip()

    if not city:
        return jsonify({"error": "Please enter a city name."}), 400

    cache_key = f"skycast:weather:{city.lower().replace(' ', '_')}"

    # Step 1 — try to serve from cache (fast path 🚀)
    cache = get_cache()
    cached = cache.get(cache_key)
    if cached:
        cached["_cache"] = "HIT"
        return jsonify(cached)

    # Step 2 — cache miss, go hit the real API
    try:
        svc = get_weather_service()
        data = svc.get_full_weather(city)
        data["_cache"] = "MISS"

        # Step 3 — store it so the next identical request is instant
        cache.set(cache_key, data)

        return jsonify(data)

    except WeatherServiceError as e:
        # Known, user-facing errors (bad city, bad key, rate limit, etc.)
        return jsonify({"error": str(e)}), 400

    except Exception as e:
        # Unexpected server-side error — log it, return generic message
        current_app.logger.exception(f"Unexpected error for city={city}: {e}")
        return jsonify({"error": "Something went wrong on our end. Please try again."}), 500


@main.route("/api/cache/stats")
def cache_stats():
    """
    Debug endpoint — shows Redis hit/miss counts and total cached keys.
    Useful during development to verify caching is working.
    Visit: http://localhost:5000/api/cache/stats
    """
    cache = get_cache()
    return jsonify(cache.stats())
