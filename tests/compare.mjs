import puppeteer from 'puppeteer-core';
import { BASE, chromePath, startServer } from './server.mjs';
import { answerFor, MATCH } from './mock-data.mjs';
import { readFileSync } from 'node:fs';
const prefix = process.argv[2];
const server = await startServer();
const browser = await puppeteer.launch({executablePath:chromePath(),headless:true});
try {
  const data=JSON.parse(readFileSync("fixtures.json","utf8"));
  const next = data.matches.find(m=>m.uid==="fd-560812");
  if (prefix.endsWith('after')) next.provisional=true; // same round as the Python test
  data.matches=[data.matches[1],next];
  for (const [width,lang,theme] of [[390,'en','dark'],[1280,'en','light'],[390,'pt','light'],[1280,'pt','dark']]) {
    const page=await browser.newPage();
    page.on("pageerror",err=>console.error(err.message));
    await page.setViewport({width,height:width===390?880:820});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.evaluateOnNewDocument(t=>{
      localStorage.setItem("mp.theme", JSON.stringify(t));
      const now=Date.parse("2027-01-01T20:00:00Z");
      const Base=Date;
      window.Date=class extends Base {constructor(...a){super(...(a.length?a:[now]));} static now(){return now;}};
    },theme);
    let details=false;
    await page.setRequestInterception(true);
    page.on('request',r=>{
      const u=r.url();
      if (!details && new URL(u).pathname.endsWith('/fixtures.json')) return r.respond({status:200,contentType:'application/json',body:JSON.stringify(data)});
      const a=answerFor(u);
      return a?r.respond(a):u.startsWith(BASE)?r.continue():r.abort();
    });
    for (const screen of ["fixtures","details","sources"]) {
      if (screen!=='sources') {
        details=screen==='details';
        await page.goto(BASE+'?lang='+lang+(details?'&match='+encodeURIComponent(MATCH.uid):''),{waitUntil:"networkidle0"});
        await page.waitForSelector(details?'#md-share':'#list .match',{timeout:6000});
      } else {
        await page.keyboard.press("Escape");
        await page.waitForFunction(()=>!document.querySelector('#mddlg').open);
        await page.evaluate(()=>document.querySelector('#how-h').scrollIntoView());
      }
      await page.evaluate(()=>document.fonts.ready);
      const name=prefix+'-'+width+'-'+lang+'-'+screen+'.jpg';
      await page.screenshot({path:name,type:'jpeg',quality:88});
      console.log("Captured",name);
    }
    await page.close();
  }
} finally {await browser.close();server.kill();}
