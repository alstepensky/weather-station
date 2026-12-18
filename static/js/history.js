let historyChart = null;
let requestId = 0;

const metrics = {
    temperature: {
        label: "Temperature",
        unit: "°C",
        color: "#fbbf24"
    },
    humidity: {
        label: "Humidity",
        unit: "%",
        color: "#38bdf8"
    },
    wind_speed: {
        label: "Wind Speed",
        unit: "km/h",
        color: "#a78bfa"
    }
};

function formatHistoryTime(timestamp) {
    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jerusalem",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).format(new Date(timestamp))
      .replaceAll("/", "-")
      .replace(",", "");
}

async function loadHistory() {
    const id = ++requestId;

    const metric = document.getElementById("history-metric").value;
    const hours = document.getElementById("history-range").value;
    const status = document.getElementById("history-status");
    const config = metrics[metric];

    status.textContent = "Loading history...";

    try {
        const response = await fetch(`/api/history?hours=${hours}`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (id !== requestId) return;

        if (historyChart) {
            historyChart.destroy();
            historyChart = null;
        }

        if (!data.records.length) {
            status.textContent = "No historical data available.";
            return;
        }

        const points = data.records.map(record => ({
            x: new Date(record.observed_at).getTime(),
            y: record[metric]
        }));

        historyChart = new Chart(
            document.getElementById("history-chart"),
            {
                type: "line",

                data: {
                    datasets: [{
                        label: `${config.label} (${config.unit})`,
                        data: points,
                        borderColor: config.color,
                        backgroundColor: config.color,
                        borderWidth: 2,
                        pointRadius: points.length > 150 ? 0 : 3,
                        pointHoverRadius: 6,
                        tension: 0.25,
                        spanGaps: 16 * 60 * 1000
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    parsing: false,

                    interaction: {
                        mode: "nearest",
                        intersect: false
                    },

                    plugins: {
                        legend: {
                            labels: {
                                color: "#f1f5f9"
                            }
                        },

                        tooltip: {
                            callbacks: {
                                title: items =>
                                    formatHistoryTime(items[0].parsed.x),

                                label: item =>
                                    `${config.label}: ${item.parsed.y} ${config.unit}`
                            }
                        }
                    },

                    scales: {
                        x: {
                            type: "linear",
                            ticks: {
                                color: "#94a3b8",
                                maxTicksLimit: 6,
                                callback: value =>
                                    formatHistoryTime(value)
                            },
                            grid: {
                                color: "#334155"
                            }
                        },

                        y: {
                            ticks: {
                                color: "#94a3b8",
                                callback: value =>
                                    `${value} ${config.unit}`
                            },
                            grid: {
                                color: "#334155"
                            }
                        }
                    }
                }
            }
        );

        status.textContent = `${data.records.length} records`;

    } catch (error) {
        if (id !== requestId) return;

        console.error(error);
        status.textContent = "Unable to load weather history.";
    }
}

document.getElementById("history-metric")
    .addEventListener("change", loadHistory);

document.getElementById("history-range")
    .addEventListener("change", loadHistory);

loadHistory();

setInterval(loadHistory, 15 * 60 * 1000);
