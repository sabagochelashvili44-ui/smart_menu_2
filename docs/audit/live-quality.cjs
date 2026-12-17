// node --import tsx docs/audit/live-quality.cjs [--live-once]
// Harness only: real route and prompt builders, fixture menu and no DB/cache/network side effects.
const fs=require('node:fs'),Module=require('node:module'),assert=require('node:assert/strict');
const path=require('node:path'),dir=__dirname,at=n=>path.join(dir,n),read=n=>JSON.parse(fs.readFileSync(at(n),'utf8'));
const live=process.argv.includes('--live-once'),netFetch=global.fetch;
require('@next/env').loadEnvConfig(process.cwd(),true,{info(){},error(){}});
const credential=process.env.GEMINI_API_KEY?.trim()||process.env.GOOGLE_API_KEY?.trim();
global.fetch=async()=>{throw Error('Network disabled for route');};
process.env.GEMINI_API_KEY='fixture-placeholder';delete process.env.GOOGLE_API_KEY;
const fixture=read('fixtures/georgian-house-menu.json');
const dishes=fixture.dishes.map(d=>({...d,pairing_dish_ids:null,wine_pairing:null}));
const priorQ='One Georgian main and one drink together for 30 GEL or less, before service?';
const priorA='One main and one drink at or below ₾30.00: Mchadi Cornbread at ₾5.00 and Still Water (500 ml) at ₾3.00, together ₾8.00.\nDISH_IDS: 4551ef9a-29b2-4b40-8391-b93658b67758,9516b268-6969-4f67-9827-015d64f85f63';
const priorReport=fs.readFileSync(at('guest-results.md'),'utf8');assert(priorReport.includes(priorQ)&&priorReport.includes(priorA));
const browserHistory=process.argv.includes('--browser-history');
const cases=[{q:'Do you have unicorn dragon stew?',history:[]},{q:'А если теперь всего 1 GEL на двоих?',history:[{role:'user',content:priorQ},{role:'assistant',content:browserHistory?priorA.split('\n')[0]:priorA}]}].slice(browserHistory?1:0);
if(browserHistory)assert(priorReport.includes(`Exact history sent: ${JSON.stringify(cases[0].history)}`));
let captured, replay;
const mocks={'server-only':{},'@google/genai':{GoogleGenAI:class{models={generateContent:async({model,contents,config})=>{
  assert.equal(model,'gemini-3.5-flash-lite');assert.equal(config.maxOutputTokens,1024);assert(!config.cachedContent);assert(!captured);
  captured={model,body:{contents,systemInstruction:{parts:[{text:config.systemInstruction}]},generationConfig:{maxOutputTokens:config.maxOutputTokens,temperature:config.temperature,candidateCount:1}}};
  return {text:replay||'Unknown on this menu.\nDISH_IDS: none'};
}};}},
'@/lib/ai-usage':{recordAiUsage:async()=>{},usageFromGeminiChunks:()=>null},
'@/lib/dish-popularity':{enrichDishesWithPopularity:async(_,menu)=>menu},
'@/lib/restaurant-ai-host':{ensureRestaurantAiHost:async()=>null},
'@/lib/ai-waiter-menu':{filterMenuBySelectedTag:(d,t)=>{assert(!t);return d;},loadWaiterRestaurant:async()=>({name:'Georgian House',percent:fixture.serviceFeePercent}),loadWaiterMenuDishes:async()=>dishes},
'@/lib/gemini-menu-cache':{hashChefMenuCache:()=>'audit',peekGeminiMenuCache:()=>null,shouldCreateGeminiMenuCache:()=>false,CHEF_SLOW_RESPONSE_MS:7000},
'@/lib/guest-demand':{offMenuDishQuery:()=>null,menuCoversQuery:()=>false,insertOffMenuRequest:async()=>{}},
'@/lib/public-api-guard':{rateLimitPublicApi:()=>({ok:true})}};
const load=Module._load;Module._load=function(spec,...args){return Object.hasOwn(mocks,spec)?mocks[spec]:load.call(this,spec,...args)};
const post=require('../../src/app/api/ai-waiter/route').POST;
async function assemble(c,answer){
 captured=null;replay=answer;
 const req=new Request('http://guest.invalid/api/ai-waiter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[...c.history,{role:'user',content:c.q}],menuContext:{locale:'en',restaurantId:fixture.restaurantId}})});
 const res=await post(req);const events=(await res.text()).split('\n').filter(l=>l.startsWith('data: ')).map(l=>JSON.parse(l.slice(6)));
 assert(captured&&events.at(-1)?.done,'Expected exactly one provider call and completed fixture route');
 return {payload:captured,served:events.at(-1).result};
}
async function main(){
 const pre=[]; // Serial by design: one capture per request.
 for(const c of cases)pre.push((await assemble(c)).payload);
 const prior=browserHistory?read('live-quality-reservation.json').aggregate:read('cost-live-reservation.json').reservedUSD+read('cost-count-reservation.json').conservativeInputReservationUSD;
 const bounds=pre.map(p=>((Buffer.byteLength(JSON.stringify(p.body))+1024)*.30+1024*2.50)/1e6);
 const aggregate=prior+bounds.reduce((s,n)=>s+n,0);
 assert(prior>.79&&aggregate<1);console.log({prior,bounds,aggregate});
 const prefix=browserHistory?'live-quality-browser-history':'live-quality',receipt=`${prefix}-receipts.json`;
 if(live){
  assert(credential&&!fs.existsSync(at(receipt))&&Date.now()<Date.UTC(2027,0,1));
  fs.writeFileSync(at(`${prefix}-reservation.json`),JSON.stringify({prior,bounds,aggregate},null,2)+'\n',{flag:'wx'});
  const rows=[];
  for(const [i,p] of pre.entries()){
   const start=performance.now();
   const res=await netFetch(`https://generativelanguage.googleapis.com/v1beta/models/${p.model}:generateContent`,{method:'POST',redirect:'error',headers:{'x-goog-api-key':credential,'Content-Type':'application/json'},body:JSON.stringify(p.body),signal:AbortSignal.timeout(22000)});
   if(!res.ok)throw Error(`HTTP ${res.status}; no retry`);
   const answer=await res.json(),elapsedMs=Math.round(performance.now()-start);
   const reply=answer.candidates[0].content.parts.filter(x=>!x.thought).map(x=>x.text||'').join('');
   const m=answer.usageMetadata;assert(m.promptTokenCount>0);
   const finished=await assemble(cases[i],reply);
   assert.deepEqual(finished.payload,p);
   rows.push({...cases[i],model:p.model,elapsedMs,input:m.promptTokenCount,cached:m.cachedContentTokenCount||0,output:m.candidatesTokenCount||0,thoughts:m.thoughtsTokenCount||0,finishReason:answer.candidates[0].finishReason,reply,served:finished.served});
   fs.writeFileSync(at(receipt),JSON.stringify(rows,null,2)+'\n');
  }
 }else if(fs.existsSync(at(receipt))){
  const rows=read(receipt);assert.equal(rows.length,cases.length);
  for(const [i,row] of rows.entries())assert.equal((await assemble(cases[i],row.reply)).served,row.served);
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
