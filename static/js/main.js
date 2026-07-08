/**
 * SkyCast — Frontend JavaScript
 *
 * This file handles everything the user sees:
 *  - Form submission & city chip clicks
 *  - Fetching weather data from our Flask /api/weather endpoint
 *  - Populating all the UI cards
 *  - Changing the page background based on weather condition
 *  - Loading states and error handling
 *
 * We're keeping this vanilla JS (no framework needed — it's a single page!).
 * Each function has a clear name and a comment explaining its job.
 */

"use strict";

// ─────────────────────────────────────────────────────────────────────────────
// DOM References — grab everything once up front, not inside every function
// ─────────────────────────────────────────────────────────────────────────────
const body            = document.getElementById("body");
const searchForm      = document.getElementById("searchForm");
const cityInput       = document.getElementById("cityInput");
const searchBtn       = document.getElementById("searchBtn");
const btnText         = searchBtn.querySelector(".btn-text");
const btnSpinner      = document.getElementById("btnSpinner");

const errorBanner     = document.getElementById("errorBanner");
const errorMsg        = document.getElementById("errorMsg");
const errorClose      = document.getElementById("errorClose");

const dashboard       = document.getElementById("dashboard");

// Current weather elements
const cityName        = document.getElementById("cityName");
const cityCountry     = document.getElementById("cityCountry");
const currentDatetime = document.getElementById("currentDatetime");
const currentIcon     = document.getElementById("currentIcon");
const currentCondition= document.getElementById("currentCondition");
const currentTemp     = document.getElementById("currentTemp");
const tempHigh        = document.getElementById("tempHigh");
const tempLow         = document.getElementById("tempLow");
const feelsLike       = document.getElementById("feelsLike");

// Metric elements
const windSpeed       = document.getElementById("windSpeed");
const windDir         = document.getElementById("windDir");
const humidity        = document.getElementById("humidity");
const humidityLevel   = document.getElementById("humidityLevel");
const uvIndex         = document.getElementById("uvIndex");
const uvLevel         = document.getElementById("uvLevel");
const pressure        = document.getElementById("pressure");
const pressureLevel   = document.getElementById("pressureLevel");
const visibility      = document.getElementById("visibility");
const visibilityLevel = document.getElementById("visibilityLevel");
const sunriseEl       = document.getElementById("sunrise");
const sunsetEl        = document.getElementById("sunset");

// Forecast + cache badge
const forecastGrid    = document.getElementById("forecastGrid");
const cacheBadge      = document.getElementById("cacheBadge");
const cacheBadgeIcon  = document.getElementById("cacheBadgeIcon");
const cacheBadgeText  = document.getElementById("cacheBadgeText");


// ─────────────────────────────────────────────────────────────────────────────
// EVENT LISTENERS
// ─────────────────────────────────────────────────────────────────────────────

// Main search form submit
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (city) fetchWeather(city);
});

// Quick city chip buttons (event delegation — one listener for all chips)
document.querySelector(".quick-cities").addEventListener("click", (e) => {
  const chip = e.target.closest(".city-chip");
  if (!chip) return;
  const city = chip.dataset.city;
  cityInput.value = city;
  fetchWeather(city);
});

// Dismiss error banner
errorClose.addEventListener("click", hideError);


// ─────────────────────────────────────────────────────────────────────────────
// MAIN DATA FETCH
// ─────────────────────────────────────────────────────────────────────────────

/**
 * fetchWeather(city)
 *
 * Calls our Flask /api/weather endpoint (which itself talks to
 * OpenWeatherMap and checks Redis cache). Then hands the data off
 * to populate functions.
 */
async function fetchWeather(city) {
  setLoadingState(true);
  hideError();

  try {
    const response = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
    const data = await response.json();

    // Flask returns { error: "..." } with a non-200 status for known errors
    if (!response.ok || data.error) {
      showError(data.error || "Failed to fetch weather data.");
      return;
    }

    // Everything looks good — update the UI!
    populateCurrentWeather(data.current);
    populateForecast(data.forecast);
    updateCacheBadge(data._cache);
    updateBackground(data.current.condition, data.current.icon_code);
    showDashboard();

  } catch (err) {
    // Network-level failure (user is offline, server crashed, etc.)
    showError("Could not reach the server. Are you connected to the internet?");
    console.error("fetchWeather error:", err);
  } finally {
    setLoadingState(false);
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// UI POPULATION FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * populateCurrentWeather(current)
 *
 * Takes the normalised "current" object from our API
 * and fills in all the current weather card + metric cards.
 */
function populateCurrentWeather(c) {
  // Location & time
  cityName.textContent     = c.city;
  cityCountry.textContent  = c.country;
  currentDatetime.textContent = formatDateTime(c.dt, c.timezone);

  // Weather icon & condition
  currentIcon.src          = c.icon_url;
  currentIcon.alt          = c.description;
  currentCondition.textContent = c.description;

  // Temperature block
  currentTemp.textContent  = c.temp;
  tempHigh.textContent     = `↑ ${c.temp_max}°C`;
  tempLow.textContent      = `↓ ${c.temp_min}°C`;
  feelsLike.textContent    = `Feels like ${c.feels_like}°C`;

  // ── Metrics ──────────────────────────────────────────────────────────────

  // Wind
  windSpeed.textContent    = `${c.wind_speed} km/h`;
  windDir.textContent      = degreesToCompass(c.wind_deg);

  // Humidity
  humidity.textContent     = `${c.humidity} %`;
  humidityLevel.textContent = classifyHumidity(c.humidity);

  // UV Index
  const uv = c.uv_index ?? "—";
  uvIndex.textContent      = uv;
  uvLevel.textContent      = uv !== "—" ? classifyUV(uv) : "";

  // Pressure
  pressure.textContent     = `${c.pressure} hPa`;
  pressureLevel.textContent = classifyPressure(c.pressure);

  // Visibility
  visibility.textContent   = `${c.visibility_km} km`;
  visibilityLevel.textContent = classifyVisibility(c.visibility_km);

  // Sunrise / Sunset — convert Unix timestamps
  const tz = c.timezone;
  sunriseEl.textContent    = formatUnixToLocal(c.sunrise, tz);
  sunsetEl.textContent     = `Sunset: ${formatUnixToLocal(c.sunset, tz)}`;
}

/**
 * populateForecast(forecastList)
 *
 * Builds the 5-day forecast cards dynamically and injects them into the grid.
 */
function populateForecast(forecastList) {
  forecastGrid.innerHTML = "";  // clear previous results

  // Skip "today" if it's the first entry (it's already shown in the current card)
  const today = new Date().toISOString().slice(0, 10);
  const days = forecastList.filter(d => d.date !== today).slice(0, 5);

  days.forEach(day => {
    const card = document.createElement("div");
    card.className = "forecast-card glass-card";

    card.innerHTML = `
      <p class="forecast-day">${day.day_name}</p>
      <img
        class="forecast-icon"
        src="${day.icon_url}"
        alt="${day.description}"
        loading="lazy"
      />
      <p class="forecast-condition">${day.condition}</p>
      <div class="forecast-temps">
        <span class="forecast-high">${day.temp_max}°</span>
        <span class="forecast-low">${day.temp_min}°</span>
      </div>
      ${day.pop > 0 ? `<p class="forecast-rain">🌧 ${day.pop}%</p>` : ""}
    `;

    forecastGrid.appendChild(card);
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// BACKGROUND THEME SWITCHER
// ─────────────────────────────────────────────────────────────────────────────

// Map OpenWeatherMap condition names → our CSS classes
const CONDITION_CLASS_MAP = {
  "Clear":        "clear",
  "Clouds":       "clouds",
  "Rain":         "rain",
  "Drizzle":      "drizzle",
  "Thunderstorm": "thunderstorm",
  "Snow":         "snow",
  "Mist":         "mist",
  "Fog":          "fog",
  "Haze":         "haze",
  "Smoke":        "haze",
  "Dust":         "haze",
  "Sand":         "haze",
  "Ash":          "haze",
  "Squall":       "clouds",
  "Tornado":      "thunderstorm",
};

/**
 * updateBackground(condition, iconCode)
 *
 * Changes the body's CSS class to give the page a different gradient
 * based on weather condition (and whether it's day or night).
 *
 * iconCode ends in "d" for day and "n" for night from OpenWeatherMap.
 */
function updateBackground(condition, iconCode) {
  const isNight = iconCode && iconCode.endsWith("n");
  const base = CONDITION_CLASS_MAP[condition] || "default";

  // Remove all existing weather classes
  const weatherClasses = [...body.classList].filter(c => c.startsWith("weather-"));
  body.classList.remove(...weatherClasses);

  // Clear day / night gets separate classes for drama 🌙
  if (base === "clear") {
    body.classList.add(isNight ? "weather-clear-night" : "weather-clear-day");
  } else {
    body.classList.add(`weather-${base}`);
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// CACHE BADGE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * updateCacheBadge(status)
 *
 * Shows whether this response was served from Redis cache (fast ⚡)
 * or required a fresh API call. Useful to verify caching is working.
 */
function updateCacheBadge(status) {
  if (status === "HIT") {
    cacheBadgeIcon.textContent = "🟢";
    cacheBadgeText.textContent = "Served from Redis cache";
  } else {
    cacheBadgeIcon.textContent = "🟡";
    cacheBadgeText.textContent = "Fresh API response";
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// HELPER / UTILITY FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * degreesToCompass(deg)
 * Converts a wind direction in degrees to a compass label like "NE" or "SSW".
 */
function degreesToCompass(deg) {
  const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
                "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const idx = Math.round(deg / 22.5) % 16;
  return dirs[idx];
}

/**
 * classifyHumidity(pct)
 * Turns a humidity percentage into a human-readable label.
 */
function classifyHumidity(pct) {
  if (pct < 30) return "Very Dry";
  if (pct < 50) return "Comfortable";
  if (pct < 70) return "Moderate";
  if (pct < 85) return "Humid";
  return "Very Humid";
}

/**
 * classifyUV(index)
 * UV index classification based on WHO guidelines.
 */
function classifyUV(index) {
  if (index < 3)  return "Low";
  if (index < 6)  return "Moderate";
  if (index < 8)  return "High";
  if (index < 11) return "Very High";
  return "Extreme ☠️";
}

/**
 * classifyPressure(hPa)
 * Sea-level pressure classification.
 */
function classifyPressure(hPa) {
  if (hPa < 1000) return "Low pressure";
  if (hPa < 1013) return "Below normal";
  if (hPa < 1022) return "Normal";
  return "High pressure";
}

/**
 * classifyVisibility(km)
 */
function classifyVisibility(km) {
  if (km < 1)  return "Very poor";
  if (km < 4)  return "Poor";
  if (km < 10) return "Moderate";
  return "Clear";
}

/**
 * formatDateTime(unixTimestamp, timezoneOffsetSeconds)
 * Returns a nice "Tuesday, 8 July 2026 · 11:30 AM" string in the city's local time.
 */
function formatDateTime(unix, tzOffset) {
  // OWM timezone offset is in seconds from UTC
  const utcMs = unix * 1000;
  const localMs = utcMs + tzOffset * 1000;
  const d = new Date(localMs);

  const days    = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const months  = ["January","February","March","April","May","June",
                   "July","August","September","October","November","December"];

  const dayName = days[d.getUTCDay()];
  const date    = d.getUTCDate();
  const month   = months[d.getUTCMonth()];
  const year    = d.getUTCFullYear();

  let hours = d.getUTCHours();
  const mins = String(d.getUTCMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${dayName}, ${date} ${month} ${year} · ${hours}:${mins} ${ampm}`;
}

/**
 * formatUnixToLocal(unix, tzOffset)
 * Returns just the time part: "6:32 AM"
 */
function formatUnixToLocal(unix, tzOffset) {
  const localMs = unix * 1000 + tzOffset * 1000;
  const d = new Date(localMs);
  let hours = d.getUTCHours();
  const mins = String(d.getUTCMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm}`;
}


// ─────────────────────────────────────────────────────────────────────────────
// UI STATE HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function setLoadingState(isLoading) {
  searchBtn.disabled = isLoading;
  btnText.classList.toggle("hidden", isLoading);
  btnSpinner.classList.toggle("hidden", !isLoading);
}

function showError(msg) {
  errorMsg.textContent = msg;
  errorBanner.classList.remove("hidden");
}

function hideError() {
  errorBanner.classList.add("hidden");
}

function showDashboard() {
  dashboard.classList.remove("hidden");
  // Smooth scroll to results
  dashboard.scrollIntoView({ behavior: "smooth", block: "start" });
}
