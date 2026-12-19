(() => {
    "use strict";
    const {$,text,dateTime,json,formatValue}=Dashboard;
    const metrics = {
        temperature:{label:"Temperature",unit:"°C",color:"--max"},
        humidity:{label:"Humidity",unit:"%",color:"--accent"},
        wind_speed:{label:"Wind speed",unit:"km/h",color:"--violet"}
    };
    const cache=new Map();
    let hours=24, chart=null, controller=null, generation=0;
    const readMetric=()=>metrics[$("history-metric").value];
    const color=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const dateLabel=(timestamp,short)=> {
        const formatted=dateTime(timestamp).split(" ");
        return short?formatted[1]:formatted[0];
    };
    function render(records) {
        const key=$("history-metric").value, config=readMetric(), accent=color(config.color);
        const points=records.map(record=>({x:Date.parse(record.observed_at),y:Number.isFinite(record[key])?record[key]:null})).filter(p=>Number.isFinite(p.x)).sort((a,b)=>a.x-b.x);
        text("chart-label",config.label+" ("+config.unit+")");
        $("chart-legend").querySelector("i").style.background=accent;
        text("history-count",records.length+" records");
        if (chart) {chart.destroy();chart=null;}
        $("chart-placeholder").hidden=points.some(p=>p.y!==null);
        if (!$("chart-placeholder").hidden) text("chart-placeholder","No historical data available for this selection.");
        text("chart-date-range",points.length?dateLabel(points[0].x,false)+" – "+dateLabel(points.at(-1).x,false):"");
        $("history-chart").setAttribute("aria-label",config.label+" history, "+records.length+" saved records, last "+hours+" hours");
        if (!points.some(p=>p.y!==null)) return;
        // Separate disconnected groups rather than inserting made-up observations.
        const groups=[];
        for (const p of points) {
            const group=groups.at(-1), prev=group?.at(-1);
            if (!prev || p.x-prev.x>16*60000 || prev.y===null || p.y===null) groups.push([p]);
            else group.push(p);
        }
        const datasets=groups.map(group=>({
            label:config.label,data:group,borderColor:accent,
            backgroundColor:ctx=>{
                const area=ctx.chart.chartArea;
                if (!area) return "transparent";
                const gradient=ctx.chart.ctx.createLinearGradient(0,area.top,0,area.bottom);
                gradient.addColorStop(0,accent+"35");gradient.addColorStop(1,accent+"03");return gradient;
            },
            fill:"origin",borderWidth:2,pointRadius:group.length===1?2:0,pointHoverRadius:5,pointHitRadius:12,
            cubicInterpolationMode:"monotone",tension:.3,spanGaps:false
        }));
        chart=new Chart($("history-chart"),{
            type:"line",data:{datasets},options:{
                responsive:true,maintainAspectRatio:false,parsing:false,animation:false,
                interaction:{mode:"nearest",axis:"x",intersect:false},
                plugins:{legend:{display:false},tooltip:{displayColors:false,backgroundColor:color("--card"),titleColor:color("--text"),bodyColor:color("--text"),borderWidth:1,borderColor:color("--border"),padding:12,
                    callbacks:{title:items=>dateTime(items[0].parsed.x),label:item=>config.label+": "+formatValue(item.parsed.y,key==="humidity"?0:1)+" "+config.unit}}},
                scales:{
                    x:{type:"linear",min:Date.now()-hours*3600000,max:Date.now(),
                        afterBuildTicks:axis=>{
                            const step=(hours===24?4:hours===168?24:120)*3600000;
                            axis.ticks=[];
                            for(let x=Math.ceil(axis.min/step)*step;x<=axis.max;x+=step)axis.ticks.push({value:x});
                        },grid:{color:color("--grid")},border:{display:false},
                        ticks:{color:color("--muted"),maxTicksLimit:6,callback:value=>dateLabel(value,hours===24),maxRotation:0,font:{size:12}}},
                    y:{grid:{color:color("--grid")},border:{display:false},suggestedMin:key==="humidity"?0:undefined,suggestedMax:key==="humidity"?100:undefined,
                        ticks:{color:color("--muted"),maxTicksLimit:6,callback:value=>value+" "+config.unit,font:{size:12}}}
                }
            }
        });
    }
    async function load() {
        const requestHours=hours,id=++generation;
        controller?.abort();controller=new AbortController();
        $("history-panel").setAttribute("aria-busy","true");
        if (cache.has(hours)) render(cache.get(hours));
        else {
            chart?.destroy();chart=null;
            $("chart-placeholder").hidden=false;text("chart-placeholder","Loading history…");
            text("history-count","—");text("chart-date-range","");
        }
        text("history-status","Refreshing history…");$("history-retry").hidden=true;
        try {
            const data=await json("/api/history?hours="+requestHours,controller.signal);
            if (id!==generation) return;
            if (!Array.isArray(data.records)) throw new Error("Invalid history response");
            cache.set(requestHours,data.records);render(data.records);
            text("history-status",data.records.length+" saved records · gaps represent missing observations");
        } catch(error) {
            if (id!==generation) return;
            if (cache.has(requestHours)) {
                render(cache.get(requestHours));text("history-status","History unavailable · showing cached records");
            } else {
                $("chart-placeholder").hidden=false;text("chart-placeholder","History unavailable");
                text("history-status","Could not load records");
            }
            $("history-retry").hidden=false;
        } finally {
            if (id===generation) {
                $("history-panel").classList.remove("loading");
                $("history-panel").setAttribute("aria-busy","false");
            }
        }
    }
    $("history-metric").addEventListener("change",()=>{if(cache.has(hours))render(cache.get(hours));else load();});
    document.querySelectorAll("[data-hours]").forEach(button=>button.addEventListener("click",()=>{
        hours=Number(button.dataset.hours);
        document.querySelectorAll("[data-hours]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
        load();
    }));
    $("history-retry").addEventListener("click",load);
    document.addEventListener("weather-theme-change",()=>{if(cache.has(hours))render(cache.get(hours));});
    window.History={load};
})();
