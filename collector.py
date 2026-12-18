from datetime import datetime, timezone

import psycopg

from weather import fetch_weather


def collect_weather():
    data = fetch_weather("GMT")
    current = data["current"]

    observed_at = datetime.fromisoformat(
        current["time"]
    ).replace(tzinfo=timezone.utc)

    with psycopg.connect(connect_timeout=10) as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                INSERT INTO weather_history (
                    location,
                    observed_at,
                    temperature,
                    humidity,
                    wind_speed,
                    weather_code
                )
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (location, observed_at)
                DO NOTHING
            """, (
                "Ramat Gan",
                observed_at,
                current["temperature_2m"],
                current["relative_humidity_2m"],
                current["wind_speed_10m"],
                current["weather_code"]
            ))

            inserted = cursor.rowcount

    if inserted:
        print(f"Weather data saved: {observed_at}")
    else:
        print(f"Record already exists: {observed_at}")


if __name__ == "__main__":
    collect_weather()
