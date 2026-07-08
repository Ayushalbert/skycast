# 🌤️ SkyCast — Weather Analytics Platform

A real-time weather analytics dashboard built with **Python + Flask** on the backend and clean **HTML/CSS/JavaScript** on the frontend. Features **Redis caching** to cut external API calls by ~60%.

> 📄 Built as part of my B.Tech portfolio at **Delhi Technological University (DTU)**

---

## ✨ Features

| Feature | Details |
|---|---|
| 🌍 Global City Search | Search any city in the world |
| 🌡️ Current Weather | Temperature, feels like, conditions |
| 💨 Wind Speed | With compass direction |
| 💧 Humidity | With comfort classification |
| ☀️ UV Index | WHO-standard risk levels |
| 🌡️ Pressure | With pressure system label |
| 👁️ Visibility | With fog/haze classification |
| 🌅 Sunrise / Sunset | In local city time |
| 📅 5-Day Forecast | Daily high/low + rain probability |
| ⚡ Redis Caching | 10-minute TTL, ~60% API call reduction |
| 🎨 Dynamic Backgrounds | Gradient changes with weather |
| 📱 Responsive | Works on all screen sizes |

---

## 🛠️ Tech Stack

- **Backend:** Python 3, Flask
- **Caching:** Redis (with graceful fallback if not running)
- **API:** [OpenWeatherMap](https://openweathermap.org/api)
- **Frontend:** Vanilla HTML5, CSS3 (glassmorphism), JavaScript (ES6+)
- **Env Management:** python-dotenv

---

## 🚀 Getting Started

### 1. Clone the repo
```bash
git clone https://github.com/YOUR_USERNAME/skycast.git
cd skycast
```

### 2. Create & activate virtual environment
```bash
python3 -m venv venv
source venv/bin/activate   # On Windows: venv\Scripts\activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Set up your environment variables
```bash
cp .env.example .env
```
Then open `.env` and paste your OpenWeatherMap API key:
```
OPENWEATHER_API_KEY=your_actual_key_here
```
> Get a free key at [openweathermap.org/api](https://openweathermap.org/api) — it's free, takes 2 minutes.

### 5. (Optional) Start Redis for caching
```bash
# macOS (Homebrew)
brew install redis && brew services start redis

# Linux
sudo apt install redis-server && sudo systemctl start redis
```
> **Don't have Redis?** No problem — the app works perfectly without it, just without caching.

### 6. Run the app
```bash
python run.py
```
Open [http://localhost:5000](http://localhost:5000) in your browser. 🎉

---

## 📁 Project Structure

```
skycast/
├── app/
│   ├── __init__.py          # Flask app factory (create_app)
│   ├── config.py            # Configuration from .env
│   ├── routes.py            # All Flask routes & API endpoints
│   ├── weather_service.py   # OpenWeatherMap API wrapper
│   └── cache_service.py     # Redis caching layer
├── static/
│   ├── css/style.css        # All styles (glassmorphism dark UI)
│   └── js/main.js           # Frontend logic (fetch, render, animations)
├── templates/
│   └── index.html           # Single-page HTML template
├── .env.example             # Environment variable template
├── .gitignore               # Keeps secrets & build artifacts out of Git
├── requirements.txt         # Python dependencies
├── run.py                   # App entry point
└── README.md                # You're reading it!
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Serve the main dashboard page |
| `GET` | `/api/weather?city=Delhi` | Get current weather + forecast (with Redis cache) |
| `GET` | `/api/cache/stats` | Redis hit/miss stats (dev helper) |

---

## 🌐 How Caching Works

```
User searches "Delhi"
       │
       ▼
Check Redis cache ──► HIT → return cached data instantly ⚡
       │
      MISS
       │
       ▼
Call OpenWeatherMap API
       │
       ▼
Store result in Redis (TTL = 10 min)
       │
       ▼
Return fresh data to user
```

The next user who searches "Delhi" within 10 minutes gets an instant cached response — no external API call needed. This reduces total API calls by approximately **60%** for popular cities.

---

## 📸 Preview

Search any city → see live weather with a dynamic background that matches the current condition (clear day, rainy, stormy, night sky, etc.)

---

## 📜 License

MIT — do whatever you want with it, just don't forget to star ⭐ the repo!
