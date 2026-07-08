import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "skycast-secret-key-change-in-prod")
    OPENWEATHER_API_KEY = os.getenv("OPENWEATHER_API_KEY", "")
    REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
    REDIS_PORT = int(os.getenv("REDIS_PORT", 6379))
    REDIS_DB = int(os.getenv("REDIS_DB", 0))
    CACHE_TTL = int(os.getenv("CACHE_TTL", 600))  # 10 minutes
    DEBUG = os.getenv("DEBUG", "True") == "True"
