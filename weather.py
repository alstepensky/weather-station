import json
from urllib.request import urlopen
from urllib.error import URLError

URL = (
    "https://api.open-meteo.com/v1/forecast"
    "?latitude=32.08&longitude=34.81"
    "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"
    "&daily=temperature_2m_max,temperature_2m_min,weather_code,"
    "precipitation_probability_max,sunrise,sunset"
    "&forecast_days=7"
)

def fetch_weather(timezone="Asia/Jerusalem", *, include_hourly=False):
    url = f"{URL}&timezone={timezone}"

    if include_hourly:
        url += "&hourly=temperature_2m,precipitation_probability,weather_code,is_day"

    with urlopen(url, timeout=10) as response:
        return json.load(response)


if __name__ == "__main__":
    try:
        data = fetch_weather()
        print(json.dumps(data, indent=4))

    except (URLError, TimeoutError, json.JSONDecodeError) as error:
        print(f"Failed to fetch weather data: {error}")
        raise SystemExit(1)
