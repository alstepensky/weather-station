/* Run with Node and Playwright against the locally running Flask app.
   API fixtures are intercepted ONLY within this test browser. */
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
(async()=>{
 const browser=await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];page.on("pageerror",error=>errors.push(error.message));
 const now=Date.now(), local=new Date(now+2*3600000).toISOString().slice(0,16);
 const dates=Array.from({length:7},(_,i)=>new Date(Date.parse(local.slice(0,10)+"T12:00Z")+i*86400000).toISOString().slice(0,10));
 const current={time:local,temperature_2m:16.7,relative_humidity_2m:63,wind_speed_10m:8.4,weather_code:2};
 const daily={time:dates,temperature_2m_min:[8,9,10,10,11,12,10],temperature_2m_max:[18,19,20,18,16,21,22],weather_code:[2,0,1,61,80,3,0],precipitation_probability_max:[5,0,0,80,45,10,0],sunrise:dates.map(d=>d+"T06:40"),sunset:dates.map(d=>d+"T16:45")};
 const hourlyTimes=Array.from({length:168},(_,i)=>new Date(Date.parse(dates[0]+"T00:00Z")+i*3600000).toISOString().slice(0,16));
 const hourly={time:hourlyTimes,temperature_2m:hourlyTimes.map(()=>16.5),precipitation_probability:hourlyTimes.map(()=>10),weather_code:hourlyTimes.map(()=>2),is_day:hourlyTimes.map(t=>Number(t.slice(11,13)>=7&&t.slice(11,13)<17))};
 let fail=false, requests=[], empty=false;
 await page.route("**/api/weather?hourly=1",route=>route.fulfill({status:fail?502:200,json:fail?{error:"offline"}:{current,daily,hourly,utc_offset_seconds:7200}}));
 await page.route("**/api/status",route=>route.fulfill({status:fail?503:200,json:{last_saved_at:new Date(now-60000).toISOString(),last_observed_at:new Date(now-300000).toISOString()}}));
 await page.route("**/api/history?*",route=>{
    const hours=Number(new URL(route.request().url()).searchParams.get("hours"));requests.push(hours);
    const records=empty?[]:Array.from({length:hours===24?80:120},(_,i)=>({observed_at:new Date(now-(hours===24?((80-i)*15+(i<40?30:0))*60000:(120-i)*60*60000)).toISOString(),temperature:14+Math.sin(i/8)*4,humidity:60+Math.sin(i/8)*7,wind_speed:5+Math.sin(i/8)*2,weather_code:2}));
    return route.fulfill({status:fail?503:200,json:{location:"Ramat Gan",hours,records}});
 });
 await page.goto("http://127.0.0.1:5000");
 await page.waitForFunction(()=>document.querySelector("#api-status").textContent==="Available"&&document.querySelector("#history-count").textContent==="80 records");
 await page.waitForFunction(()=>document.querySelector("#collection-status").textContent==="Recent data");
 assert.equal(await page.locator(".forecast-card").count(),7);
 assert.equal(await page.locator(".forecast-card.today").count(),1);
 assert.equal(await page.locator(".forecast-card .range-values").first().locator("span").first().getAttribute("class"),"min-temp");
 assert.ok(await page.locator(".forecast-card .range-track").first().evaluate(el=>el.clientWidth>el.clientHeight*5));
 assert.match(await page.locator("#current-date").textContent(),/\d{2}-\d{2}-\d{4}/);
 assert.equal(await page.locator("#hourly-panel").isVisible(),false);
 await page.locator("#hourly-toggle").click();
 assert.equal(await page.locator(".hourly-card").count(),24);
 assert.equal(await page.locator("#hourly-panel").isVisible(),true);
 assert.ok(await page.locator("#hourly-forecast").evaluate(el=>el.scrollWidth>el.clientWidth));
 await page.locator("#hourly-toggle").click();
 assert.equal(await page.locator("#hourly-panel").isVisible(),false);
 assert.match(await page.locator("#temperature").textContent(),/16\.7°C/);
 assert.equal(await page.evaluate(()=>Chart.getChart("history-chart").data.datasets.length),2);
 const width=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,viewport:innerWidth,height:document.documentElement.scrollHeight,view:innerHeight}));
 assert.equal(width.doc,width.viewport);
 assert.ok(width.height<=width.view,JSON.stringify(width));
 if(process.env.PREVIEW_DIR) await page.screenshot({path:path.join(process.env.PREVIEW_DIR,"weather-desktop.png"),fullPage:true});
 await page.locator("#theme-button").click();
 assert.equal(await page.locator("html").getAttribute("data-theme"),"light");
 await page.waitForTimeout(250);
 if(process.env.PREVIEW_DIR) await page.screenshot({path:path.join(process.env.PREVIEW_DIR,"weather-light.png"),fullPage:true});
 await page.locator("#history-metric").selectOption("humidity");
 assert.match(await page.locator("#chart-label").textContent(),/Humidity/);
 await page.getByRole("button",{name:"7 days",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector("#history-count").textContent==="120 records");
 assert.ok(requests.includes(168));
 await page.getByRole("button",{name:"30 days",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector("#history-panel").getAttribute("aria-busy")==="false");
 assert.ok(requests.includes(720));
 fail=true;
 await page.getByRole("button",{name:"Refresh weather and history"}).click();
 await page.waitForFunction(()=>document.querySelector("#api-status").textContent==="Unavailable"&&document.querySelector("#history-status").textContent.includes("cached"));
 assert.match(await page.locator("#temperature").textContent(),/16\.7°C/);
 assert.equal(await page.locator(".forecast-card").count(),7);
 assert.equal(await page.locator(".hourly-card").count(),24);
 assert.equal(await page.locator("#collection-status").textContent(),"Status unavailable");
 fail=false;empty=true;
 await page.locator("#history-retry").click();
 await page.waitForFunction(()=>document.querySelector("#history-count").textContent==="0 records");
 assert.match(await page.locator("#chart-placeholder").textContent(),/No historical data/);
 await page.locator("#weather-retry").click();
 await page.waitForFunction(()=>document.querySelector("#api-status").textContent==="Available");
 empty=false;
 await page.getByRole("button",{name:"24h",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector("#history-count").textContent==="80 records");
 await page.locator("#theme-button").click();
 for (const size of [{width:1440,height:900},{width:2560,height:1440},{width:3840,height:2160},{width:390,height:844}]){
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),size.width,"page overflow at "+size.width);
    if(size.width>=1440)assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),"vertical overflow at "+size.width+" (height: "+await page.evaluate(()=>document.documentElement.scrollHeight)+")");
 }
 assert.ok(await page.locator("#forecast").evaluate(el=>el.scrollWidth>el.clientWidth));
 if(process.env.PREVIEW_DIR) await page.screenshot({path:path.join(process.env.PREVIEW_DIR,"weather-mobile.png"),fullPage:true});
 assert.deepEqual(errors,[]);
 console.log("Dashboard browser checks passed: desktop/mobile, history ranges, metric, gaps, theme, failures, retries, empty data, date and hourly forecast.");
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
