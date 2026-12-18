function formatDate(date) {
    const [year, month, day] = date.slice(0, 10).split("-");
    return `${day}-${month}-${year}`;
}

function weatherCondition(code, night = false) {
    if (code == null) return ["❔", "Unknown"];

    if (code === 0) return [night ? "🌙" : "☀️", "Clear"];
    if (code === 1) return [night ? "🌙" : "🌤️", "Mostly clear"];
    if (code === 2) return ["⛅", "Partly cloudy"];
    if (code === 3) return ["☁️", "Overcast"];

    if ([45, 48].includes(code))
        return ["🌫️", "Fog"];

    if ([51, 53, 55, 56, 57].includes(code))
        return ["🌦️", "Drizzle"];

    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code))
        return ["🌧️", "Rain"];

    if ([71, 73, 75, 77, 85, 86].includes(code))
        return ["❄️", "Snow"];

    if ([95, 96, 97, 99].includes(code))
        return ["⛈️", "Thunderstorm"];

    return ["❔", "Unknown"];
}

function setText(id, value) {
    document.getElementById(id).textContent = value;
}

function temperature(value) {
    return Number.isFinite(value) ? `${value}°C` : "--";
}

async function loadWeather() {
    const status = document.getElementById("status");

    try {
        const response = await fetch("/api/weather");

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        const current = data.current;
        const daily = data.daily;

        const today = daily.time.indexOf(
            current.time.slice(0, 10)
        );

        const sunrise = daily.sunrise[today];
        const sunset = daily.sunset[today];

        const night = sunrise && sunset
            ? current.time < sunrise || current.time >= sunset
            : false;

        const [icon, description] =
            weatherCondition(current.weather_code, night);

        // Current weather
        setText("temperature",
            temperature(current.temperature_2m));

        setText("humidity",
            `${current.relative_humidity_2m}%`);

        setText("wind",
            `${current.wind_speed_10m} km/h`);

        setText("weather-icon", icon);
        setText("weather-description", description);

        // Today's minimum and maximum
        setText("today-min",
            temperature(daily.temperature_2m_min[today]));

        setText("today-max",
            temperature(daily.temperature_2m_max[today]));

        // Sunrise and sunset
        setText("sunrise",
            sunrise?.slice(11, 16) ?? "--:--");

        setText("sunset",
            sunset?.slice(11, 16) ?? "--:--");

        // Last update
        setText("last-updated",
    	    `Weather data: ${formatDate(current.time)} ${current.time.slice(11, 16)}`);

        // 7-day forecast
        const forecast = document.getElementById("forecast");
        forecast.replaceChildren();

        daily.time.forEach((date, i) => {
            const card = document.createElement("div");
            card.className = "forecast-card";

            const [dayIcon, dayDescription] =
                weatherCondition(daily.weather_code[i]);

            const values = [
                [formatDate(date), "forecast-date"],
                [dayIcon, "forecast-icon"],
                [dayDescription, "forecast-description"],
                [`Max ${temperature(daily.temperature_2m_max[i])}`, "max-temp"],
                [`Min ${temperature(daily.temperature_2m_min[i])}`, "min-temp"],
                [`💧 Rain: ${daily.precipitation_probability_max[i]}%`, "rain"]
            ];

            values.forEach(([value, className]) => {
                const line = document.createElement("p");
                line.className = className;
                line.textContent = value;
                card.appendChild(line);
            });

            forecast.appendChild(card);
        });

        status.textContent = "";

    } catch (error) {
        console.error(error);
        status.textContent = "Unable to refresh weather data.";
    }
}

// Initial loading
loadWeather();

// Refresh every 15 minutes
setInterval(loadWeather, 15 * 60 * 1000);
