/* eslint-disable @typescript-eslint/no-require-imports */
// Standalone offline route integration test, no dev server or .env file.
const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const Module = require("node:module");
const { dishes, restaurantId } = require("../docs/audit/fixtures/georgian-house-menu.json");
const dish = dishes.find(d => d.name_en === "Lobio in a Clay Pot");
assert.ok(dish?.is_available);
const q = "Hello, could you help me choose tonight?";
const success = "Lobio in a Clay Pot is a warm Georgian bean dish.";
const partial = "Let me check the menu";
const models = ["gemini-3.5-flash-lite","gemini-3.6-flash","gemini-3.8-flash"];
let spec, attempts, network = 0, admin = 0;
process.env.GEMINI_API_KEY = "offline-placeholder";
delete process.env.GOOGLE_API_KEY;
process.env.CHEF_DIAGNOSTICS = "1";
global.fetch = async () => { network++; throw Error("offline only"); };

function providerError(fault) {
  if (fault === "timeout") return new DOMException("Injected SDK deadline", "TimeoutError");
  return Object.assign(new Error(`Injected provider ${fault}`), {name:"ApiError", status:Number(fault)});
}
class FakeGenAI {
  constructor(options) {
    assert.equal(options.httpOptions.retryOptions.attempts,1);
    this.models = {generateContentStream: async ({model, config}) => {
      const step = spec.plan[attempts.length];
      attempts.push({model, cached:!!config.cachedContent, outcome:step ?? "UNEXPECTED"});
      assert.equal(config.httpOptions.retryOptions.attempts,1);
      assert.equal(config.httpOptions.timeout,22000);
      assert.ok(config.abortSignal instanceof AbortSignal);
      if (step === "ok") return (async function*(){ yield {text:success}; })();
      if (step === "partial-timeout") return (async function*(){
        yield {text:partial};
        throw providerError("timeout");
      })();
      if (!step) throw Error("Unexpected generation");
      throw providerError(step);
    }};
  }
}
const mocks = {
  "server-only":{},
  "@google/genai": {GoogleGenAI:FakeGenAI},
  "@/lib/supabaseAdmin":{createSupabaseAdminClient:()=>{admin++; throw Error("database access forbidden");}},
  "@/lib/restaurant-ai-host":{ensureRestaurantAiHost:async()=>null},
  "@/lib/ai-waiter-menu":{
    loadWaiterMenuDishes:async()=>[dish],
    loadWaiterRestaurant:async()=>({name:"Georgian House",percent:10}),
    filterMenuBySelectedTag:menu=>menu,
  },
  "@/lib/dish-popularity":{enrichDishesWithPopularity:async(_,menu)=>menu},
  "@/lib/gemini-menu-cache":{
    CHEF_SLOW_RESPONSE_MS:8000,hashChefMenuCache:()=>"fixture",
    peekGeminiMenuCache:()=>spec.warm?"cachedContents/offline":null,
    shouldCreateGeminiMenuCache:()=>false
  },
};
const load=Module._load;
Module._load=function(name,...args) {
  if(Object.hasOwn(mocks,name))return mocks[name];
  return load.call(this,name,...args);
};
const { POST }=require("../src/app/api/ai-waiter/route");
const report=[];
function post(prompt=q, bucket="provider-faults") {
  return POST(new Request("http://offline.invalid/api/ai-waiter",{
    method:"POST",headers:{"content-type":"application/json","x-real-ip":bucket},
    body:JSON.stringify({messages:[{role:"user",content:prompt}],menuContext:{locale:"en",restaurantId}})
  }));
}
async function exercise(s) {
  spec=s; attempts=[];
  const start=performance.now();
  const response=await post();
  const wire=await response.text();
  const ms=(performance.now()-start).toFixed(2);
  const frames=wire.trimEnd().split("\n\n");
  assert.equal(response.status,200);
  assert.match(response.headers.get("content-type"),/text\/event-stream/);
  assert.equal(frames.shift(),": connected");
  const events=frames.map(f=>{assert.match(f,/^data: /); return JSON.parse(f.slice(6));});
  const last=events.at(-1);
  const terminal=events.filter(e=>e.done||e.error);
  assert.deepEqual(terminal,[last]); // one, and only one, terminal event
  assert.deepEqual(attempts.map(a=>a.outcome),s.plan);
  assert.deepEqual(attempts.map(a=>a.model),s.models);
  assert.deepEqual(attempts.map(a=>a.cached),s.plan.map((_,i)=>Boolean(s.warm)&&i===0));
  const recovered=s.plan.at(-1)==="ok";
  if(recovered){
    assert.equal(last.done,true);
    assert.equal(last.meta.model,s.models.at(-1));
    assert.ok(last.result.startsWith(success));
    assert.ok(!last.result.includes(partial));
    assert.deepEqual(last.availableIds,[dish.id]);
  } else assert.deepEqual(last,{error:"Failed to generate AI response"});
  const deltas=events.slice(0,-1).map(e=>{assert.deepEqual(Object.keys(e),["text"]);return e.text;});
  assert.deepEqual(deltas,s.plan[0]==="ok"?[success]:s.plan[0]==="partial-timeout"?[partial]:[]);
  report.push({name:s.name,attempts:[...attempts],wire,ms,recovered});
}
async function main(){
  const originalError=console.error;
  console.error=(...args)=>{if(args[0]!=="Gemini Failure Details:")originalError(...args);};
  try{
    await exercise({name:"Healthy control",plan:["ok"],models:models.slice(0,1)});
    for (const fault of ["timeout","503","429"]){
      await exercise({name:`${fault}: next model recovers`,plan:[fault,"ok"],models:models.slice(0,2)});
      await exercise({name:`${fault}: all models fail`,plan:[fault,fault,fault],models});
    }
    await exercise({name:"Timeout after partial streamed text, next model recovers",plan:["partial-timeout","ok"],models:models.slice(0,2)});
    await exercise({name:"Warm cache: 503, same-model uncached retry recovers",warm:true,plan:["503","ok"],models:[models[0],models[0]]});
    await exercise({name:"Warm cache: persistent 429 exhausts all attempts",warm:true,plan:["429","429","429","429"],models:[models[0],...models]});
  }finally{console.error=originalError;}

  // A separate isolated persona for the public inbound limit. Fixed time
  // makes the minute boundary reproducible without sleeping or making requests elsewhere.
  const now=Date.now;
  let time=now();
  Date.now=()=>time;
  spec={plan:[]}; attempts=[];
  let rejection, retryAfter, resumed;
  try {
    const same=()=>post("How much is Lobio in a Clay Pot?","inbound-limit-fixture");
    for(let i=1;i<=12;i++){
      const r=await same();
      assert.equal(r.status,200);
      assert.match(await r.text(),/"path":"local_fact"/);
    }
    const limited=await same();
    assert.equal(limited.status,429);
    assert.match(limited.headers.get("content-type"),/application\/json/);
    retryAfter=limited.headers.get("retry-after"); assert.equal(retryAfter,"60");
    rejection=await limited.text();
    assert.deepEqual(JSON.parse(rejection),{error:"Too many requests. Try again shortly."});
    time+=60_001;
    const r=await same(); assert.equal(r.status,200);
    resumed=await r.text(); assert.match(resumed,/"path":"local_fact"/);
    assert.equal(attempts.length,0);
  }finally{Date.now=now;}
  assert.equal(network,0); assert.equal(admin,0);
  const count=report.reduce((a,r)=>a+r.attempts.length,0);
  const doc=[
    "# Provider fault injection: guest chat", "",
    `Reproduce: \`node --require tsx/cjs scripts/audit-provider-faults.cjs\`. ${report.length} one-POST scenarios and one inbound limiter sequence passed. ${count} simulated SDK generation invocations; zero network calls and database connections. This is separate from the guest functional totals.`,
    "",`Each provider case sends the single English guest message “${q}” through the actual Next POST handler and reads the stream to EOF. It uses one authentic Georgian House dish, a mocked SDK stream, mocked catalog/cache services, and no credentials. Cold and warm refer to the handler's cache lookup result. Faults are injected at the SDK boundary, not by an actual network server: 429/503 are status-bearing exceptions, timeout throws immediately (also tested mid-stream). The 22 s request timeout, abort signal and retryOptions.attempts=1 are checked, not real elapsed timeout enforcement or SDK internal HTTP behavior. Times below measure only in-process work. No live reliability, billing or timeout-duration claims.`,
    "", "## What one user message can trigger",
    "- A cold Lite call followed by one timeout, 503 or 429: two generation attempts if the first fallback succeeds; three if the same error persists. All three statuses follow the same fallback chain.",
    "- With a cached primary, a 503 can recover on the same model without cache. Persistent 429 produces four SDK invocations: cached Lite, uncached Lite, Flash, then fallback Flash. This test observes retry count, not provider charges.",
    "- The HTTP response is 200 SSE even on exhausted provider failures, ending in an error event. If the primary emitted partial text before timing out, that text is visible as a delta; only the terminal result replaces it with the recovered answer. Fallback prose is not streamed twice.",
    "",...report.flatMap((r,i)=>[
      `## ${i+1}. ${r.name}`,`One POST; ${r.attempts.length} generation attempt(s); ${r.recovered?"terminal success":"terminal guest error"}; ${r.ms} ms. In order:`,
      ...r.attempts.map((a,j)=>`${j+1}. ${a.model}, ${a.cached?"cached":"uncached"} → ${a.outcome}`),
      "", "Exact SSE (development diagnostics enabled):","```text",r.wire.trimEnd(),"```",""
    ]),
    "## Inbound app limiter (distinct from provider 429)",
    `Same restaurant, same simulated client, same named price prompt. First 12 POSTs returned HTTP 200/local_fact. POST 13: HTTP 429 JSON (not SSE), Retry-After: ${retryAfter}, exact body: \`${rejection}\`. No SDK invocation for any of the 14 requests. Advancing the test clock by 60,001 ms reopened the bucket. POST 14, HTTP 200 exact stream:`,
    "```text",resumed.trimEnd(),"```",""
  ];
  writeFileSync("docs/audit/provider-faults.md",doc.join("\n"));
  console.log(`${report.length+1} checks passed; ${count} simulated SDK generation attempts; zero external calls.`);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
