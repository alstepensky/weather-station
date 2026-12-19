from datetime import timedelta
from flask import Flask, jsonify, render_template, request
from urllib.error import URLError
from json import JSONDecodeError

import psycopg
from psycopg.rows import dict_row

from weather import fetch_weather

app = Flask(__name__)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/weather")
def get_weather():
    try:
        return jsonify(fetch_weather(include_hourly=request.args.get("hourly") == "1"))

    except (URLError, TimeoutError, JSONDecodeError) as error:
        app.logger.error("Weather API error: %s", error)
        return jsonify({
            "error": "Weather service unavailable"
        }), 502


@app.route("/api/history")
def get_history():
    try:
        hours = int(request.args.get("hours", "24"))

        if not 1 <= hours <= 720:
            raise ValueError

    except ValueError:
        return jsonify({
            "error": "Hours must be between 1 and 720"
        }), 400

    try:
        with psycopg.connect(
            connect_timeout=5,
            row_factory=dict_row
        ) as conn:

            with conn.cursor() as cursor:
                cursor.execute("""
                    SELECT
                        observed_at,
                        temperature,
                        humidity,
                        wind_speed,
                        weather_code
                    FROM weather_history
                    WHERE location = %s
                    AND observed_at >= NOW() - %s
                    ORDER BY observed_at ASC
                """, (
                    "Ramat Gan",
                    timedelta(hours=hours)
                ))

                records = cursor.fetchall()

        for record in records:
            record["observed_at"] = (
                record["observed_at"].isoformat()
            )

        return jsonify({
            "location": "Ramat Gan",
            "hours": hours,
            "records": records
        })

    except psycopg.Error as error:
        app.logger.error("Database error: %s", error)
        return jsonify({
            "error": "Database unavailable"
        }), 503


@app.route("/api/status")
def get_status():
    """Read collection timestamps without changing the collector or its schema."""
    try:
        with psycopg.connect(connect_timeout=5, row_factory=dict_row) as conn:
            with conn.cursor() as cursor:
                cursor.execute("""
                    SELECT MAX(created_at) AS last_saved_at,
                           MAX(observed_at) AS last_observed_at
                    FROM weather_history
                    WHERE location = %s
                """, ("Ramat Gan",))
                record = cursor.fetchone()

        return jsonify({
            key: value.isoformat() if value is not None else None
            for key, value in record.items()
        })

    except psycopg.Error as error:
        app.logger.error("Collection status database error: %s", error)
        return jsonify({"error": "Database unavailable"}), 503


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
