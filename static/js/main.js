/**
 * SkyCast v2 — Frontend JavaScript
 *
 * Now with:
 *  - Leaflet.js interactive weather map (with OWM tile overlay)
 *  - Layer switcher (precipitation / clouds / temp / wind)
 *  - Chart.js precipitation probability bar chart
 *  - Humidity progress bar
 *  - All previous functionality preserved and improved
 */

"use strict";

// ─────────────────────────────────────────────────────────────────────────────
// Read the OWM API key we passed from Flask → HTML (for map tile overlay)
// ─────────────────────────────────────────────────────────────────────────────
const APP_CONFIG     = document.getElementById("appConfig");
const OWM_API_KEY    = APP_CONFIG ? APP_CONFIG.dataset.weatherApiKey : "";

// ─────────────────────────────────────────────────────────────────────────────
// DOM References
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

// Current weather
const cityNameEl      = document.getElementById("cityName");
const cityCountryEl   = document.getElementById("cityCountry");
const currentDatetime = document.getElementById("currentDatetime");
const currentIcon     = document.getElementById("currentIcon");
const currentCondEl   = document.getElementById("currentCondition");
const currentTempEl   = document.getElementById("currentTemp");
const tempHighEl      = document.getElementById("tempHigh");
const tempLowEl       = document.getElementById("tempLow");
const feelsLikeEl     = document.getElementById("feelsLike");
const humidityBarFill = document.getElementById("humidityBarFill");
const humidityBarVal  = document.getElementById("humidityBarVal");

// Metrics
const windSpeedEl     = document.getElementById("windSpeed");
const windDirEl       = document.getElementById("windDir");
const humidityEl      = document.getElementById("humidity");
const humidityLvlEl   = document.getElementById("humidityLevel");
const uvIndexEl       = document.getElementById("uvIndex");
const uvLevelEl       = document.getElementById("uvLevel");
const pressureEl      = document.getElementById("pressure");
const pressureLvlEl   = document.getElementById("pressureLevel");
const visibilityEl    = document.getElementById("visibility");
const visibilityLvlEl = document.getElementById("visibilityLevel");
const sunriseEl       = document.getElementById("sunrise");
const sunsetEl        = document.getElementById("sunset");

// Precipitation summary stats
const maxRainChanceEl = document.getElementById("maxRainChance");
const rainyDaysEl     = document.getElementById("rainyDays");
const driestDayEl     = document.getElementById("driestDay");

// Forecast + cache badge
const forecastGrid    = document.getElementById("forecastGrid");
const cacheBadgeIcon  = document.getElementById("cacheBadgeIcon");
const cacheBadgeText  = document.getElementById("cacheBadgeText");


// ─────────────────────────────────────────────────────────────────────────────
// STATE — things we keep in memory across calls
// ─────────────────────────────────────────────────────────────────────────────
let leafletMap        = null;   // Leaflet map instance
let owmOverlayLayer   = null;   // Current OWM tile overlay layer
let cityMarker        = null;   // Pulsing city marker
let precipChart       = null;   // Chart.js instance
let activeLayerId     = "precipitation_new";  // Currently active map layer


// ─────────────────────────────────────────────────────────────────────────────
// EVENT LISTENERS
// ─────────────────────────────────────────────────────────────────────────────

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (city) fetchWeather(city);
});

// Quick city chips — one listener via event delegation
document.querySelector(".quick-cities").addEventListener("click", (e) => {
  const chip = e.target.closest(".city-chip");
  if (!chip) return;
  cityInput.value = chip.dataset.city;
  fetchWeather(chip.dataset.city);
});

// Dismiss error
errorClose.addEventListener("click", hideError);

// Map layer buttons — toggle which OWM overlay to show
document.getElementById("mapLayerBtns").addEventListener("click", (e) => {
  const btn = e.target.closest(".layer-btn");
  if (!btn || !leafletMap) return;

  document.querySelectorAll(".layer-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  activeLayerId = btn.dataset.layer;
  setMapOverlay(activeLayerId);
});


// ─────────────────────────────────────────────────────────────────────────────
// MAIN DATA FETCH
// ─────────────────────────────────────────────────────────────────────────────

/**
 * fetchWeather(city)
 * Calls /api/weather, then populates all sections in one go.
 */
async function fetchWeather(city) {
  setLoadingState(true);
  hideError();

  try {
    const response = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
    const data     = await response.json();

    if (!response.ok || data.error) {
      showError(data.error || "Failed to fetch weather data.");
      return;
    }

    // Populate every section
    populateCurrentWeather(data.current);
    populateForecast(data.forecast);
    populatePrecipChart(data.forecast);
    updateCacheBadge(data._cache);
    updateBackground(data.current.condition, data.current.icon_code);
    initOrUpdateMap(data.current.coord.lat, data.current.coord.lon, data.current.city);
    showDashboard();

  } catch (err) {
    showError("Could not reach the server. Are you connected to the internet?");
    console.error("fetchWeather error:", err);
  } finally {
    setLoadingState(false);
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// UI POPULATION — CURRENT WEATHER
// ─────────────────────────────────────────────────────────────────────────────

function populateCurrentWeather(c) {
  // Location & time
  cityNameEl.textContent     = c.city;
  cityCountryEl.textContent  = c.country;
  currentDatetime.textContent = formatDateTime(c.dt, c.timezone);

  // Icon & condition
  currentIcon.src            = c.icon_url;
  currentIcon.alt            = c.description;
  currentCondEl.textContent  = c.description;

  // Temperature
  currentTempEl.textContent  = c.temp;
  tempHighEl.textContent     = `↑ ${c.temp_max}°C`;
  tempLowEl.textContent      = `↓ ${c.temp_min}°C`;
  feelsLikeEl.textContent    = `Feels like ${c.feels_like}°C`;

  // Humidity bar (animated fill)
  humidityBarFill.style.width = `${c.humidity}%`;
  humidityBarVal.textContent  = `${c.humidity}%`;

  // Metrics
  windSpeedEl.textContent    = `${c.wind_speed} km/h`;
  windDirEl.textContent      = degreesToCompass(c.wind_deg);

  humidityEl.textContent     = `${c.humidity} %`;
  humidityLvlEl.textContent  = classifyHumidity(c.humidity);

  const uv = c.uv_index ?? "—";
  uvIndexEl.textContent      = uv;
  uvLevelEl.textContent      = uv !== "—" ? classifyUV(uv) : "";

  pressureEl.textContent     = `${c.pressure} hPa`;
  pressureLvlEl.textContent  = classifyPressure(c.pressure);

  visibilityEl.textContent   = `${c.visibility_km} km`;
  visibilityLvlEl.textContent = classifyVisibility(c.visibility_km);

  const tz = c.timezone;
  sunriseEl.textContent      = formatUnixToLocal(c.sunrise, tz);
  sunsetEl.textContent       = `Sunset: ${formatUnixToLocal(c.sunset, tz)}`;
}


// ─────────────────────────────────────────────────────────────────────────────
// UI POPULATION — 5-DAY FORECAST CARDS
// ─────────────────────────────────────────────────────────────────────────────

function populateForecast(forecastList) {
  forecastGrid.innerHTML = "";

  const today = new Date().toISOString().slice(0, 10);
  const days  = forecastList.filter(d => d.date !== today).slice(0, 5);

  days.forEach(day => {
    const card = document.createElement("div");
    card.className = "forecast-card glass-card";

    // Format the date number (e.g., "8 Jul")
    const dateObj   = new Date(day.date + "T12:00:00Z");
    const dateLabel = `${dateObj.getUTCDate()} ${dateObj.toLocaleString("en", { month: "short", timeZone: "UTC" })}`;

    card.innerHTML = `
      <p class="forecast-day">${day.day_name}</p>
      <p class="forecast-date-num">${dateLabel}</p>
      <img class="forecast-icon" src="${day.icon_url}" alt="${day.description}" loading="lazy" />
      <p class="forecast-condition">${day.condition}</p>
      <div class="forecast-temps">
        <span class="forecast-high">${day.temp_max}°</span>
        <span class="forecast-low">${day.temp_min}°</span>
      </div>
      ${day.pop > 10 ? `<p class="forecast-rain">🌧 ${day.pop}%</p>` : ""}
    `;

    forecastGrid.appendChild(card);
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// PRECIPITATION CHART (Chart.js)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * populatePrecipChart(forecastList)
 *
 * Builds a beautiful bar chart showing rain probability (%) for the
 * next 5 days, plus fills the summary stats below the chart.
 */
function populatePrecipChart(forecastList) {
  const today = new Date().toISOString().slice(0, 10);
  const days  = forecastList.filter(d => d.date !== today).slice(0, 5);

  const labels = days.map(d => {
    const dateObj = new Date(d.date + "T12:00:00Z");
    return `${d.day_name} ${dateObj.getUTCDate()}`;
  });
  const pops   = days.map(d => d.pop);

  // Build gradient colour per bar based on rainfall amount
  const getBarColor = (pop) => {
    if (pop >= 70) return "rgba(96, 165, 250, 0.9)";   // heavy — bright blue
    if (pop >= 40) return "rgba(96, 165, 250, 0.65)";  // moderate
    if (pop >= 20) return "rgba(96, 165, 250, 0.4)";   // light
    return "rgba(96, 165, 250, 0.2)";                   // dry
  };

  const barColors = pops.map(getBarColor);

  const ctx = document.getElementById("precipChart").getContext("2d");

  // Destroy previous chart instance if it exists (prevents canvas re-use error)
  if (precipChart) precipChart.destroy();

  precipChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Rain Probability (%)",
        data: pops,
        backgroundColor: barColors,
        borderColor: barColors.map(c => c.replace(/[\d.]+\)$/, "1)")),
        borderWidth: 1,
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 800, easing: "easeInOutQuart" },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(15,23,42,0.9)",
          borderColor: "rgba(79,156,249,0.3)",
          borderWidth: 1,
          titleColor: "#94a3b8",
          bodyColor: "#f1f5f9",
          padding: 10,
          callbacks: {
            label: (ctx) => `  Rain chance: ${ctx.parsed.y}%`,
          }
        }
      },
      scales: {
        x: {
          grid: { color: "rgba(255,255,255,0.05)" },
          ticks: { color: "#94a3b8", font: { size: 12, family: "Inter" } }
        },
        y: {
          min: 0, max: 100,
          grid: { color: "rgba(255,255,255,0.05)" },
          ticks: {
            color: "#94a3b8",
            font: { size: 11, family: "Inter" },
            callback: v => `${v}%`
          }
        }
      }
    }
  });

  // Fill summary stats below the chart
  const maxPop    = Math.max(...pops);
  const rainyDays = pops.filter(p => p >= 40).length;
  const driestIdx = pops.indexOf(Math.min(...pops));

  maxRainChanceEl.textContent = `${maxPop}%`;
  rainyDaysEl.textContent     = `${rainyDays} / ${days.length}`;
  driestDayEl.textContent     = labels[driestIdx] || "—";
}


// ─────────────────────────────────────────────────────────────────────────────
// LEAFLET MAP
// ─────────────────────────────────────────────────────────────────────────────

/**
 * initOrUpdateMap(lat, lon, cityName)
 *
 * On the first call: creates the Leaflet map, base tiles, OWM overlay, marker.
 * On subsequent calls: just flies the camera to the new city.
 */
function initOrUpdateMap(lat, lon, cityName) {
  if (!leafletMap) {
    // First time — create the map instance
    leafletMap = L.map("weatherMap", {
      center: [lat, lon],
      zoom: 7,
      zoomControl: true,
      attributionControl: false,  // we add our own credits
    });

    // Dark-themed base map tiles (CartoDB Dark Matter — no API key needed!)
    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      subdomains: "abcd",
      maxZoom: 19,
    }).addTo(leafletMap);

    // Add the first OWM overlay layer
    addOWMOverlay(activeLayerId);

  } else {
    // Already exists — just fly to the new city
    leafletMap.flyTo([lat, lon], 7, { duration: 1.5 });
  }

  // Update or create the pulsing city marker
  if (cityMarker) leafletMap.removeLayer(cityMarker);

  const pulseIcon = L.divIcon({
    className: "",
    html: `<div class="map-pulse-marker"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });

  cityMarker = L.marker([lat, lon], { icon: pulseIcon })
    .addTo(leafletMap)
    .bindPopup(`
      <div style="font-family:Inter,sans-serif; font-size:13px; line-height:1.6; padding:4px 2px">
        <strong style="font-size:15px">${cityName}</strong><br>
        ${lat.toFixed(4)}°, ${lon.toFixed(4)}°
      </div>
    `, { maxWidth: 180 })
    .openPopup();
}

/**
 * addOWMOverlay(layerId)
 * Adds (or replaces) the OpenWeatherMap tile overlay on the Leaflet map.
 * Valid layerIds: precipitation_new | clouds_new | temp_new | wind_new
 */
function addOWMOverlay(layerId) {
  if (owmOverlayLayer) {
    leafletMap.removeLayer(owmOverlayLayer);
  }

  if (!OWM_API_KEY) return;  // skip if key not available

  owmOverlayLayer = L.tileLayer(
    `https://tile.openweathermap.org/map/${layerId}/{z}/{x}/{y}.png?appid=${OWM_API_KEY}`,
    { opacity: 0.65, maxZoom: 19 }
  ).addTo(leafletMap);
}

/**
 * setMapOverlay(layerId)
 * Called when user clicks a layer button.
 */
function setMapOverlay(layerId) {
  if (!leafletMap) return;
  addOWMOverlay(layerId);
}


// ─────────────────────────────────────────────────────────────────────────────
// BACKGROUND THEME
// ─────────────────────────────────────────────────────────────────────────────

const CONDITION_CLASS_MAP = {
  "Clear": "clear", "Clouds": "clouds",
  "Rain": "rain", "Drizzle": "drizzle",
  "Thunderstorm": "thunderstorm", "Snow": "snow",
  "Mist": "mist", "Fog": "fog", "Haze": "haze",
  "Smoke": "haze", "Dust": "haze", "Sand": "haze",
  "Ash": "haze", "Squall": "clouds", "Tornado": "thunderstorm",
};

function updateBackground(condition, iconCode) {
  const isNight = iconCode && iconCode.endsWith("n");
  const base    = CONDITION_CLASS_MAP[condition] || "default";
  const weatherClasses = [...body.classList].filter(c => c.startsWith("weather-"));
  body.classList.remove(...weatherClasses);
  if (base === "clear") {
    body.classList.add(isNight ? "weather-clear-night" : "weather-clear-day");
  } else {
    body.classList.add(`weather-${base}`);
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// CACHE BADGE
// ─────────────────────────────────────────────────────────────────────────────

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
// UTILITY / HELPER FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

function degreesToCompass(deg) {
  const dirs = ["N","NNE","NE","ENE","E","ESE","SE","SSE",
                "S","SSW","SW","WSW","W","WNW","NW","NNW"];
  return dirs[Math.round(deg / 22.5) % 16];
}

function classifyHumidity(pct) {
  if (pct < 30) return "Very Dry";
  if (pct < 50) return "Comfortable";
  if (pct < 70) return "Moderate";
  if (pct < 85) return "Humid";
  return "Very Humid";
}

function classifyUV(index) {
  if (index < 3)  return "Low";
  if (index < 6)  return "Moderate";
  if (index < 8)  return "High";
  if (index < 11) return "Very High";
  return "Extreme ☠️";
}

function classifyPressure(hPa) {
  if (hPa < 1000) return "Low pressure";
  if (hPa < 1013) return "Below normal";
  if (hPa < 1022) return "Normal";
  return "High pressure";
}

function classifyVisibility(km) {
  if (km < 1)  return "Very poor";
  if (km < 4)  return "Poor";
  if (km < 10) return "Moderate";
  return "Clear";
}

function formatDateTime(unix, tzOffset) {
  const localMs = unix * 1000 + tzOffset * 1000;
  const d = new Date(localMs);
  const days   = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const months = ["January","February","March","April","May","June",
                  "July","August","September","October","November","December"];
  let hours = d.getUTCHours();
  const mins = String(d.getUTCMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${days[d.getUTCDay()]}, ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${hours}:${mins} ${ampm}`;
}

function formatUnixToLocal(unix, tzOffset) {
  const d = new Date(unix * 1000 + tzOffset * 1000);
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
  setTimeout(() => {
    dashboard.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 100);
}
