
import { chromium } from "playwright-core";
const B="https://kkikkiu85.github.io/name-card/";const O="/workspace/naver-blog/name-card-app/screenshots/monitor/";
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome",args:["--no-sandbox"]});
for(const q of ["","?d=2026-12-03"]){
const c=await b.newContext({viewport:{width:360,height:800},locale:"ko-KR",timezoneId:"Asia/Seoul"});
const p=await c.newPage();const errs=[];
p.on("console",m=>{if(m.type()==="error")errs.push(m.text())});p.on("pageerror",e=>errs.push(String(e)));
p.on("response",r=>{if(r.status()>=400)errs.push(r.status()+" "+r.url())});
await p.goto(B+q);await p.waitForSelector("#today-grid > *",{timeout:20000});await p.waitForTimeout(1500);
const tag=q?"d":"default";
await p.screenshot({path:O+tag+"-list.png",fullPage:true});
const info=await p.evaluate(()=>({n:document.querySelectorAll("#today-grid > *").length,txt:document.querySelector("#today-grid").innerText,html:document.querySelector("#today-grid").children[0].outerHTML.slice(0,300)}));
console.log(tag,info.n,JSON.stringify(info.txt).slice(0,600));
await p.locator("#today-grid > *").first().click();
await p.waitForSelector("#recipient-input",{state:"visible"});
await p.fill("#recipient-input","뼈달빅");await p.fill("#name-input","박윤서");await p.fill("#message-input","건강하고 따뜻한 하루 보내세요");
await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>[...document.fonts].filter(f=>f.status==="loaded").map(f=>f.family).join(",")));
console.log("btns",await p.locator("#share-btn").count(),await p.locator("#save-png").count(),await p.locator("#share-btn").isEnabled());
await p.screenshot({path:O+tag+"-preview.png",fullPage:true});
await p.locator("#preview-canvas").screenshot({path:O+tag+"-canvas.png"});
console.log("errors",tag,JSON.stringify(errs));await c.close();}
await b.close();