# Dashboard verification
Run from the project root. These tests do not write to PostgreSQL.

- Backend: `python3 -m pip install -r requirements.txt` then `python3 -m unittest discover -s tests -v`.
- Browser: run Flask on port 5000, install Playwright and its Chromium in a local test environment and run `node tests/dashboard.browser.cjs`. If using a system Chromium, set `CHROMIUM_PATH`. The test intercepts the three API endpoints **only in the test browser**; production frontend makes real requests.
- The browser checks responsive overflow, chart gaps, all range selectors, theme changes, metric selection, API failure, retry and empty data. Optionally set `PREVIEW_DIR` to an existing directory to save screenshots of the test data.
- Live integration: run the preview container on port 5001 using the existing network and application env file. Verify `/api/weather`, `/api/history?hours=24` and `/api/status` against the real database. The added status endpoint reads existing timestamps; no schema migration, new dependency or collector change is required.

## Status semantics
Weather API availability reflects the last dashboard request. Collection status reports whether saved and observed timestamps are recent (less than 35 minutes old), not whether the cron process itself is running. A failed status query is displayed as unavailable, and the prior known last-save timestamp remains visible. The dashboard retains previously fetched weather and history in memory while the tab is open and identifies cached/stale values; it does not manufacture data. Refresh runs every 15 minutes after the previous refresh finishes.

The optional `/api/weather?hourly=1` response includes forecast series for temperature, precipitation probability, weather code and daylight. The UI displays the upcoming 24 hours in a collapsible section and never fills missing hourly observations. The default API and the collector's existing request remain unchanged.
