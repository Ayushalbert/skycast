import requests
import logging
from flask import current_app

logger = logging.getLogger(__name__)

BASE_URL = "https://api.openweathermap.org/data/2.5"
GEO_URL = "https://api.openweathermap.org/geo/1.0"


class WeatherServiceError(Exception):
    pass


class WeatherService:
    """
    Service layer for OpenWeatherMap API calls.
    Handles current weather, 5-day forecast, and UV index data.
    All responses are normalised into clean dicts for the frontend.
    """

    def __init__(self, api_key: str):
        if not api_key:
            raise WeatherServiceError("OpenWeatherMap API key is missing. Set OPENWEATHER_API_KEY in your .env file.")
        self.api_key = api_key

    def _get(self, url: str, params: dict) -> dict:
        params["appid"] = self.api_key
        try:
            resp = requests.get(url, params=params, timeout=8)
            if resp.status_code == 401:
                raise WeatherServiceError("Invalid API key. Check your OPENWEATHER_API_KEY.")
            if resp.status_code == 404:
                raise WeatherServiceError("City not found. Please check the city name.")
            if resp.status_code == 429:
                raise WeatherServiceError("API rate limit exceeded. Please wait a moment.")
            resp.raise_for_status()
            return resp.json()
        except requests.exceptions.Timeout:
            raise WeatherServiceError("Request timed out. Please try again.")
        except requests.exceptions.ConnectionError:
            raise WeatherServiceError("Network error. Check your internet connection.")
        except WeatherServiceError:
            raise
        except Exception as e:
            raise WeatherServiceError(f"Unexpected error: {str(e)}")

    def get_coordinates(self, city: str) -> tuple:
        """Return (lat, lon, full_city_name, country) for a city."""
        data = self._get(f"{GEO_URL}/direct", {"q": city, "limit": 1})
        if not data:
            raise WeatherServiceError(f"City '{city}' not found.")
        loc = data[0]
        return loc["lat"], loc["lon"], loc["name"], loc.get("country", "")

    def get_current_weather(self, city: str) -> dict:
        """Fetch and normalise current weather for a city."""
        data = self._get(f"{BASE_URL}/weather", {"q": city, "units": "metric"})
        return self._normalise_current(data)

    def get_forecast(self, city: str) -> list:
        """Fetch and normalise 5-day / 3-hour forecast for a city."""
        data = self._get(f"{BASE_URL}/forecast", {"q": city, "units": "metric"})
        return self._normalise_forecast(data)

    def get_uv_index(self, lat: float, lon: float) -> float:
        """Fetch current UV index by coordinates."""
        try:
            data = self._get(f"{BASE_URL}/uvi", {"lat": lat, "lon": lon})
            return round(data.get("value", 0), 1)
        except Exception:
            return 0.0  # UV index is supplemental; don't fail entire request

    def get_full_weather(self, city: str) -> dict:
        """
        One-call method combining current + forecast + UV.
        This is what routes.py uses. Returns a single clean dict.
        """
        current = self.get_current_weather(city)
        lat = current["coord"]["lat"]
        lon = current["coord"]["lon"]
        forecast = self.get_forecast(city)
        uv = self.get_uv_index(lat, lon)
        current["uv_index"] = uv
        return {
            "current": current,
            "forecast": forecast,
        }

    # ── Normalisation helpers ────────────────────────────────────────────────

    def _normalise_current(self, data: dict) -> dict:
        weather = data["weather"][0]
        main = data["main"]
        wind = data.get("wind", {})
        sys = data.get("sys", {})
        visibility_m = data.get("visibility", 0)

        return {
            "city": data["name"],
            "country": sys.get("country", ""),
            "coord": {"lat": data["coord"]["lat"], "lon": data["coord"]["lon"]},
            "condition": weather["main"],
            "description": weather["description"].title(),
            "icon_code": weather["icon"],
            "icon_url": f"https://openweathermap.org/img/wn/{weather['icon']}@2x.png",
            "temp": round(main["temp"]),
            "feels_like": round(main["feels_like"]),
            "temp_min": round(main["temp_min"]),
            "temp_max": round(main["temp_max"]),
            "humidity": main["humidity"],
            "pressure": main["pressure"],
            "wind_speed": round(wind.get("speed", 0) * 3.6, 1),   # m/s → km/h
            "wind_deg": wind.get("deg", 0),
            "visibility_km": round(visibility_m / 1000, 1),
            "sunrise": sys.get("sunrise", 0),
            "sunset": sys.get("sunset", 0),
            "dt": data["dt"],
            "timezone": data.get("timezone", 0),
            "uv_index": None,  # filled in by get_full_weather
        }

    def _normalise_forecast(self, data: dict) -> list:
        """Group 3-hourly forecasts into daily summaries (next 5 days)."""
        from collections import defaultdict
        from datetime import datetime, timezone

        days = defaultdict(list)
        for item in data["list"]:
            dt = datetime.fromtimestamp(item["dt"], tz=timezone.utc)
            day_key = dt.strftime("%Y-%m-%d")
            days[day_key].append(item)

        result = []
        for day_key, entries in sorted(days.items())[:6]:
            temps = [e["main"]["temp"] for e in entries]
            humidities = [e["main"]["humidity"] for e in entries]
            conditions = [e["weather"][0]["main"] for e in entries]
            icons = [e["weather"][0]["icon"] for e in entries]
            # pick noon entry for icon, fallback to first
            noon_entries = [e for e in entries if "12:" in datetime.fromtimestamp(e["dt"], tz=timezone.utc).strftime("%H:%M")]
            rep = noon_entries[0] if noon_entries else entries[len(entries) // 2]

            result.append({
                "date": day_key,
                "day_name": datetime.strptime(day_key, "%Y-%m-%d").strftime("%a"),
                "temp_max": round(max(temps)),
                "temp_min": round(min(temps)),
                "condition": rep["weather"][0]["main"],
                "description": rep["weather"][0]["description"].title(),
                "icon_code": rep["weather"][0]["icon"],
                "icon_url": f"https://openweathermap.org/img/wn/{rep['weather'][0]['icon']}@2x.png",
                "humidity": round(sum(humidities) / len(humidities)),
                "pop": round(max(e.get("pop", 0) for e in entries) * 100),
            })

        return result
