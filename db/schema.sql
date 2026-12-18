CREATE TABLE IF NOT EXISTS weather_history (
    location TEXT NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    temperature REAL NOT NULL,
    humidity SMALLINT NOT NULL CHECK (humidity BETWEEN 0 AND 100),
    wind_speed REAL NOT NULL CHECK (wind_speed >= 0),
    weather_code SMALLINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (location, observed_at)
);
