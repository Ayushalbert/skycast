"""
run.py — Entry point for SkyCast

Just run:   python run.py
Dev server starts at: http://localhost:5000
"""

from app import create_app

app = create_app()

if __name__ == "__main__":
    print("🌤️  SkyCast Weather Platform is starting...")
    print("🔗  Open http://localhost:5000 in your browser")
    print("📝  Make sure your .env file has OPENWEATHER_API_KEY set")
    print("     (See .env.example for reference)")
    print("-" * 50)
    app.run(debug=app.config["DEBUG"], host="0.0.0.0", port=7777)
