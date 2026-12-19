"""API regression tests; no production DB or external service required."""
from datetime import datetime, timezone
from unittest import TestCase, main
from unittest.mock import patch
from urllib.error import URLError
import psycopg
from app import app

class ApiTests(TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_page_and_health(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        self.assertEqual(self.client.get("/health").json, {"status": "ok"})

    @patch("app.fetch_weather")
    def test_weather_success_and_failure(self, fetch):
        fetch.return_value = {"current": {"temperature_2m": 18}}
        self.assertEqual(self.client.get("/api/weather").json, fetch.return_value)
        fetch.assert_called_with(include_hourly=False)
        self.assertEqual(self.client.get("/api/weather?hourly=1").status_code, 200)
        fetch.assert_called_with(include_hourly=True)
        fetch.side_effect = URLError("offline")
        self.assertEqual(self.client.get("/api/weather").status_code, 502)

    def test_invalid_history(self):
        for hours in ("0", "721", "oops"):
            self.assertEqual(self.client.get("/api/history?hours=" + hours).status_code, 400)

    @patch("app.psycopg.connect")
    def test_history_contract(self, connect):
        dt = datetime(2026,12,18,18,15,tzinfo=timezone.utc)
        cursor = connect.return_value.__enter__.return_value.cursor.return_value.__enter__.return_value
        cursor.fetchall.return_value = [{"observed_at":dt,"temperature":13.9,"humidity":66,"wind_speed":4,"weather_code":1}]
        response = self.client.get("/api/history?hours=24")
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json["records"][0]["observed_at"],dt.isoformat())
        self.assertEqual(response.json["hours"],24)
        self.assertEqual(response.json["location"],"Ramat Gan")

    @patch("app.psycopg.connect")
    def test_status_and_empty_database(self, connect):
        cursor = connect.return_value.__enter__.return_value.cursor.return_value.__enter__.return_value
        dt = datetime(2026,12,18,18,15,tzinfo=timezone.utc)
        cursor.fetchone.return_value = {"last_saved_at":dt,"last_observed_at":dt}
        self.assertEqual(self.client.get("/api/status").json["last_saved_at"],dt.isoformat())
        cursor.fetchone.return_value = {"last_saved_at":None,"last_observed_at":None}
        self.assertEqual(self.client.get("/api/status").json, cursor.fetchone.return_value)

    @patch("app.psycopg.connect", side_effect=psycopg.OperationalError("offline"))
    def test_db_unavailable(self, _):
        self.assertEqual(self.client.get("/api/status").status_code,503)
        self.assertEqual(self.client.get("/api/history").status_code,503)

if __name__ == "__main__":
    main()
