/* Shared formatting, icons, refresh scheduler and theme. No external runtime assets. */
(() => {
    "use strict";
    const TZ = "Asia/Jerusalem";
    const REFRESH_MS = 15 * 60 * 1000;
    const STALE_MS = 35 * 60 * 1000;
    const $ = id => document.getElementById(id);
    const text = (id, value) => { $(id).textContent = value; };
    const localParts = new Intl.DateTimeFormat("en-GB", {
        timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    });
    const dateTime = timestamp => {
        const date = new Date(timestamp);
        if (!Number.isFinite(date.getTime())) return "—";
        return localParts.format(date).replaceAll("/", "-").replace(",", "");
    };
    const dateOnly = date => /^\d{4}-\d{2}-\d{2}/.test(date || "") ? date.slice(0,10).split("-").reverse().join("-") : "—";
    const timeOnly = date => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(date || "") ? date.slice(11,16) : "—";
    const today = () => {
        const parts = Object.fromEntries(localParts.formatToParts(new Date()).map(p => [p.type,p.value]));
        return [parts.year,parts.month,parts.day].join("-");
    };
    const icon = (name, className = "icon") => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", className);
        svg.setAttribute("aria-hidden", "true");
        const use = document.createElementNS(svg.namespaceURI, "use");
        use.setAttribute("href", "/static/vendor/lucide.svg#" + name);
        svg.append(use);
        return svg;
    };
    const formatValue = (n, digits = 1) => Number.isFinite(n) ? n.toFixed(digits) : "—";
    const temperature = n => Number.isFinite(n) ? formatValue(n) + "°C" : "—";
    async function json(url, signal) {
        const timeout = AbortSignal.timeout(15000);
        const response = await fetch(url, {cache:"no-store", signal: signal ? AbortSignal.any([signal,timeout]) : timeout});
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
    }
    const status = (dot, label, state, value) => { $(dot).dataset.state = state; text(label,value); };
    let collection = null, collectionError = false, nextRefresh = 0, active = false;
    function updateCollection() {
        if (collectionError) {
            status("db-dot","collection-status","error","Status unavailable");
        } else if (collection) {
            if (!collection.last_saved_at) {
                status("db-dot","collection-status","warn","No saved records");
            } else {
                const saved = Date.parse(collection.last_saved_at);
                const observed = Date.parse(collection.last_observed_at);
                const now = Date.now();
                const recent = [saved,observed].every(t => Number.isFinite(t) && now-t < STALE_MS && t <= now+5*60000);
                status("db-dot","collection-status",recent?"ok":"warn",recent?"Recent data":"Stale data");
            }
        }
        text("last-collected",collection?.last_saved_at ? dateTime(collection.last_saved_at) : "—");
    }
    async function loadStatus() {
        try {
            const result = await json("/api/status");
            if (!Object.hasOwn(result,"last_saved_at") || !Object.hasOwn(result,"last_observed_at")) throw new Error("Invalid status");
            collection = result; collectionError = false;
        } catch (error) {
            collectionError = true;
        }
        updateCollection();
    }
    function setTheme(theme) {
        document.documentElement.dataset.theme = theme;
        const button = $("theme-button");
        button.replaceChildren(icon(theme === "dark" ? "sun" : "moon"));
        button.setAttribute("aria-label", "Switch to " + (theme === "dark" ? "light" : "dark") + " theme");
        try { localStorage.setItem("weather-theme",theme); } catch {}
        document.dispatchEvent(new Event("weather-theme-change"));
    }
    let savedTheme;
    try { savedTheme = localStorage.getItem("weather-theme"); } catch {}
    setTheme(savedTheme === "light" ? "light" : "dark");
    $("theme-button").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
    async function refresh() {
        if (active) return;
        active = true; $("refresh-button").disabled = true; text("countdown","Refreshing…");
        await Promise.allSettled([window.Weather.load(), window.History.load(), loadStatus()]);
        nextRefresh = Date.now() + REFRESH_MS;
        active = false; $("refresh-button").disabled = false;
        tick();
    }
    function tick() {
        const clock = dateTime(Date.now()).split(" ");
        text("local-date",clock[0]); text("local-time",clock[1]);
        updateCollection();
        window.Weather?.tick();
        if (active) return;
        const seconds = Math.max(0, Math.ceil((nextRefresh-Date.now())/1000));
        text("countdown",String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0"));
        if (seconds === 0) refresh();
    }
    window.Dashboard = {$,text,dateTime,dateOnly,timeOnly,today,icon,formatValue,temperature,json,status,STALE_MS,refresh};
    window.addEventListener("DOMContentLoaded", () => {
        $("refresh-button").addEventListener("click",refresh);
        refresh(); setInterval(tick,1000);
    });
})();
