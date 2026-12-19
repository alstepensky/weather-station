(() => {
    "use strict";
    const { $,text,dateOnly,timeOnly,today,icon,formatValue,temperature,json,status,STALE_MS } = Dashboard;
    let data = null, failed = false, loading = false, observationTime = NaN, renderedToday = "", renderedHour = -1;
    const weatherCondition = (code, night = false) => {
        if (code === 0) return [night?"moon":"sun","Clear","clear"];
        if (code === 1) return [night?"cloud-moon":"cloud-sun","Mostly clear","mostly"];
        if (code === 2) return [night?"cloud-moon":"cloud-sun","Partly cloudy","partly"];
        if (code === 3) return ["cloudy","Overcast","cloud"];
        if ([45,48].includes(code)) return ["cloud-fog","Fog","fog"];
        if ([51,53,55,56,57].includes(code)) return ["cloud-drizzle","Drizzle","rain"];
        if ([61,63,65,66,67,80,81,82].includes(code)) return ["cloud-rain","Rain","rain"];
        if ([71,73,75,77,85,86].includes(code)) return ["cloud-snow","Snow","snow"];
        if ([95,96,97,99].includes(code)) return ["cloud-lightning","Thunderstorm","storm"];
        return ["circle-help","Unknown","unknown"];
    };
    function renderIcon(el, condition) {
        el.replaceChildren(icon(condition[0]));
        el.dataset.kind = condition[2];
    }
    function node(tag, cls, value) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (value !== undefined) el.textContent = value;
        return el;
    }
    function validate(result) {
        if (!result?.current || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(result.current.time) ||
            !Number.isFinite(result.utc_offset_seconds) || !Array.isArray(result.daily?.time) ||
            result.daily.time.length === 0 || !result.daily.time.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new Error("Invalid weather response");
        for (const key of ["temperature_2m_min","temperature_2m_max","weather_code","precipitation_probability_max","sunrise","sunset"]) {
            if (!Array.isArray(result.daily[key]) || result.daily[key].length !== result.daily.time.length) throw new Error("Invalid forecast");
        }
        return result;
    }
    function renderForecast(daily) {
        const all = [...daily.temperature_2m_min,...daily.temperature_2m_max].filter(Number.isFinite);
        const floor = Math.min(...all), ceiling = Math.max(...all), scale = ceiling-floor || 1;
        const fragment = document.createDocumentFragment();
        const localToday = today();
        daily.time.forEach((date,i) => {
            const card = node("article","forecast-card panel");
            if (date === localToday) { card.classList.add("today"); card.setAttribute("aria-current","date"); }
            const day = new Intl.DateTimeFormat("en-GB",{weekday:"short",timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"));
            const condition = weatherCondition(daily.weather_code[i]);
            const picture = node("div","weather-icon"); renderIcon(picture,condition);
            const maximum = daily.temperature_2m_max[i], minimum = daily.temperature_2m_min[i];
            const range = node("div","range-block");
            const values = node("div","range-values");
            const max = node("span","max-temp",temperature(maximum)); max.setAttribute("aria-label","Maximum "+temperature(maximum));
            const min = node("span","min-temp",temperature(minimum)); min.setAttribute("aria-label","Minimum "+temperature(minimum));
            values.append(min,max);
            const track = node("div","range-track"); track.setAttribute("aria-hidden","true");
            if (Number.isFinite(minimum)&&Number.isFinite(maximum)&&maximum>=minimum) {
                const fill = node("div","range-fill");
                fill.style.setProperty("--low", ((minimum-floor)/scale*100)+"%");
                fill.style.setProperty("--extent", ((maximum-minimum)/scale*100)+"%");
                track.append(fill);
            }
            range.append(values,track);
            const rain = node("p","rain"); rain.append(icon("droplets"), document.createTextNode(Number.isFinite(daily.precipitation_probability_max[i]) ? formatValue(daily.precipitation_probability_max[i],0)+"%" : "—")); rain.setAttribute("aria-label","Precipitation probability: "+rain.textContent);
            card.append(node("h3","forecast-day",date===localToday?"Today · "+day:day),node("p","forecast-date",dateOnly(date)),picture,node("p","forecast-description",condition[1]),range,rain);
            fragment.append(card);
        });
        $("forecast").replaceChildren(fragment); $("forecast").setAttribute("aria-busy","false"); renderedToday=localToday;
    }
    function renderDay(daily) {
        const date = today();
        const weekday = new Intl.DateTimeFormat("en-GB",{weekday:"long",timeZone:"UTC"}).format(new Date(date+"T12:00Z"));
        text("current-date",weekday+" · "+dateOnly(date));
        $("current-date").dateTime=date;
        if (!daily) return;
        const i=daily.time.indexOf(date);
        text("today-min",temperature(daily.temperature_2m_min[i]));
        text("today-max",temperature(daily.temperature_2m_max[i]));
        text("sunrise",timeOnly(daily.sunrise[i]));
        text("sunset",timeOnly(daily.sunset[i]));
    }
    function renderHourly(result) {
        const hourly = result?.hourly;
        const grid = $("hourly-forecast");
        const message = $("hourly-message");
        const keys = ["temperature_2m","precipitation_probability","weather_code","is_day"];
        renderedHour=Math.floor(Date.now()/3600000);
        if (!Array.isArray(hourly?.time) || !keys.every(k=>Array.isArray(hourly[k])&&hourly[k].length===hourly.time.length)) {
            grid.replaceChildren(); text("hourly-period",""); message.hidden=false;
            text("hourly-message", "Hourly forecast unavailable. Refresh to retry.");
            return;
        }
        const now=Date.now(), end=now+24*3600000;
        const fragment = document.createDocumentFragment();
        let lastDay="", count=0;
        hourly.time.forEach((time,i)=>{
            const instant=Date.parse(time+"Z")-result.utc_offset_seconds*1000;
            if (!Number.isFinite(instant)||instant<now||instant>end) return;
            const [date,clock]=Dashboard.dateTime(instant).split(" ");
            const card=node("article","hourly-card");
            const condition=weatherCondition(hourly.weather_code[i],hourly.is_day[i]===0);
            const picture=node("div","weather-icon");renderIcon(picture,condition);
            picture.setAttribute("title",condition[1]);
            picture.setAttribute("role","img");picture.setAttribute("aria-label",condition[1]);
            const rain=node("p","rain");
            rain.append(icon("droplets"),document.createTextNode(Number.isFinite(hourly.precipitation_probability[i])?formatValue(hourly.precipitation_probability[i],0)+"%":"—"));
            rain.setAttribute("aria-label","Precipitation probability: "+rain.textContent);
            card.append(node("p","hourly-date",date!==lastDay?date:""),node("h3","hourly-time",clock),picture,node("strong","hourly-temp",temperature(hourly.temperature_2m[i])),rain);
            card.setAttribute("aria-label",date+" "+clock);
            lastDay=date;count+=1;fragment.append(card);
        });
        grid.replaceChildren(fragment);
        text("hourly-period",count?count+" forecast hours":"");
        message.hidden=count===24;
        if(count<24)text("hourly-message",count?"Partial forecast · unavailable hours are not estimated.":"No upcoming hourly data. Refresh to retry.");
    }
    function render(result) {
        const {current,daily} = result;
        // Open-Meteo local timestamps have no offset; the response supplies it.
        observationTime = Date.parse(current.time+"Z") - result.utc_offset_seconds*1000;
        const i = daily.time.indexOf(current.time.slice(0,10));
        const sunrise = daily.sunrise[i], sunset = daily.sunset[i];
        const night = Boolean(sunrise && sunset && (current.time < sunrise || current.time >= sunset));
        const condition = weatherCondition(current.weather_code,night);
        const temp = $("temperature");
        temp.replaceChildren(document.createTextNode(formatValue(current.temperature_2m)),node("span","","°C"));
        text("humidity",Number.isFinite(current.relative_humidity_2m)?formatValue(current.relative_humidity_2m,0)+"%":"—");
        text("wind",Number.isFinite(current.wind_speed_10m)?formatValue(current.wind_speed_10m)+" km/h":"—");
        renderDay(daily);
        renderIcon($("weather-icon"),condition); text("weather-description",condition[1]);
        const kind=condition[2];
        document.documentElement.dataset.weather = ["clear","mostly","partly"].includes(kind) ? (night?"night-clear":"day-clear") : ["storm","rain"].includes(kind)?"rain":kind==="snow"?"snow":"cloud";
        text("last-updated","Observed "+dateOnly(current.time)+" "+timeOnly(current.time));
        renderForecast(daily);
        data=result;
        renderHourly(result);
    }
    function tick() {
        const stale = data && (!Number.isFinite(observationTime)||Date.now()-observationTime>=STALE_MS||observationTime-Date.now()>5*60000);
        const badge = $("freshness");
        badge.hidden = !data || (!stale&&!failed);
        badge.textContent = stale?"Stale data":"Cached data";
        if (renderedToday !== today()) {
            renderDay(data?.daily);
            if (data) renderForecast(data.daily);
            else renderedToday=today();
        }
        if (data && renderedHour!==Math.floor(Date.now()/3600000)) renderHourly(data);
    }
    async function load() {
        if (loading) return;
        loading=true;
        $("current-panel").setAttribute("aria-busy","true");
        try {
            const result=validate(await json("/api/weather?hourly=1"));
            render(result); failed=false;
            status("api-dot","api-status","ok","Available");
            $("weather-error").hidden=true;
        } catch (error) {
            failed=true;
            status("api-dot","api-status","error","Unavailable");
            text("weather-error-text",data?"Weather API unavailable. Showing last retrieved data.":"Weather data could not be loaded.");
            $("weather-error").hidden=false;
            if (!data) {
                const empty=node("div","notice","Forecast unavailable. Retry to load data.");
                $("forecast").replaceChildren(empty); $("forecast").setAttribute("aria-busy","false");
                renderHourly(null);
            }
        } finally {
            loading=false;
            $("current-panel").classList.remove("loading"); $("current-panel").setAttribute("aria-busy","false");
            tick();
        }
    }
    $("hourly-toggle").addEventListener("click", ()=>{
        const open=$("hourly-panel").hidden;
        $("hourly-panel").hidden=!open;
        $("hourly-toggle").setAttribute("aria-expanded",String(open));
        text("hourly-chevron",open?"−":"+");
    });
    $("weather-retry").addEventListener("click",load);
    window.Weather={load,tick};
})();
