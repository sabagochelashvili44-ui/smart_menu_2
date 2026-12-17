/* eslint-disable @typescript-eslint/no-require-imports */
// node --require tsx/cjs scripts/guest-audit.cjs
// Isolated process: production route/loader + SSE, in-memory DB/cache only.
const fs = require("node:fs");
const Module = require("node:module");
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const fixture = require("../docs/audit/fixtures/georgian-house-menu.json");
const {dishes, restaurantId, serviceFeePercent} = fixture;
const orig = structuredClone(dishes);
const emptyId = "00000000-0000-4000-8000-000000000022";
const absentId = "00000000-0000-4000-8000-000000000023";
const command = "node --require tsx/cjs scripts/guest-audit.cjs";
const results = [], cache = new Map(), reads = [];
let offlineMiss = false, networkAttempts = 0;
let menuOutage = null;
let currentFee = serviceFeePercent;
let absentColumns = new Set("wine_pairing" in orig[0] ? [] : ["wine_pairing"]);
process.env.CHEF_DIAGNOSTICS = "1";
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;
global.fetch = async () => { networkAttempts++; throw Error("Network disabled"); };
const cats = [...new Set(dishes.map(d=>d.category))].map((name,i)=>({id:`c${i}`,name}));
function query(table) {
  return {select(select) {function execute(col,id,categoryIds) {
    if(categoryIds){
      assert.equal(table,"dishes");
      assert.equal(col,"category_id");
      assert.deepEqual(categoryIds,cats.map(c=>c.id));
    }else assert.equal(col,table==="restaurants"?"id":"restaurant_id");
    reads.push({table,select,id});
    const kind = table==="dishes" ? (select.split(", ").includes("name")?"full catalog":"live stock") : table;
    if(menuOutage && id===restaurantId && (menuOutage.kind===kind || (menuOutage.kind==="both" && table==="dishes"))){
      menuOutage.queries.push(kind);
      // Conventional PostgREST error tuple, NOT a fulfilled empty result or thrown exception.
      const fault={data:null,error:{code:"PGRST002",message:"Injected schema-cache connection failure"},status:503};
      return {...fault,maybeSingle:async()=>fault};
    }
    const data = table === "restaurants"
      ? id===absentId ? [] : [{name:id===restaurantId?"Georgian House":"Empty control",service_fee_percent:currentFee}]
      : id!==restaurantId ? [] : table==="categories" ? cats : table==="dishes"
        ? dishes.map(d=>({...d,category_id:cats.find(c=>c.name===d.category).id})) : null;
    assert.ok(data, `Unexpected table: ${table}`);
    // The test DB lacks wine_pairing, not pairing_dish_ids. Honor the select
    // projection on retry: returning full rows here would mask a real defect.
    const missing = table==="dishes" && [col,...select.split(", ")].find(k=>absentColumns.has(k));
    const response = missing ? {data:null,error:{code:"42703",message:`column dishes.${missing} does not exist`}} :
      {data:data.map(row=>Object.fromEntries(select.split(",").map(k=>k.trim()).map(k=>[k,row[k]]))),error:null};
    return {...response,maybeSingle:async()=>({...response,data:response.data?.[0]??null})};
  }
  return {eq:(col,id)=>execute(col,id),in:(col,ids)=>execute(col,restaurantId,ids)};
  }};
}
const mocks = {
  "server-only":{},
  "next/cache":{
    unstable_cache:(fn,key)=>async()=>{
      const k=JSON.stringify(key);
      if (!cache.has(k)) cache.set(k,structuredClone(await fn()));
      return structuredClone(cache.get(k));
    },
    revalidateTag:()=>cache.clear(),
  },
  "@/lib/supabaseAdmin":{createSupabaseAdminClient:()=>({from:query})},
  "@/lib/restaurant-ai-host":{ensureRestaurantAiHost:async()=>null},
  "@/lib/menu-translate-cache":{invalidateMenuTranslateCache:()=>{}},
  "@/lib/dish-popularity":{enrichDishesWithPopularity:async(_,menu)=>menu},
};
const load = Module._load;
Module._load=function(spec,...args){
  if(Object.hasOwn(mocks,spec)) return mocks[spec];
  if(spec==="@/lib/guest-demand") return {...load.call(this,spec,...args),insertOffMenuRequest:async()=>{}};
  return load.call(this,spec,...args);
};
const routes = {
  "/api/ai-waiter":require("../src/app/api/ai-waiter/route").POST,
  "/api/chat":require("../src/app/api/chat/route").POST,
};
const oldError=console.error;
const {parseChefReply}=require("../src/lib/chat-suggestions");
let group="Localized menu facts";
console.error=(...args)=>{
  if(args[1]?.message==="GEMINI_API_KEY is missing"){offlineMiss=true;return;}
  oldError(...args);
};
function dish(en) {
  const d = dishes.find(d=>d.name_en===en);
  assert.ok(d && d.is_available,`Required available fixture: ${en}`);
  return d;
}
const money=n=>`₾${Number(n).toFixed(2)}`;
const fact=d=>`${d.name_en} (${d.name}; ${d.name_ru}); ID ${d.id}; base ${money(d.price)}`;
const speak=r=>r.split(/\nDISH_IDS:/)[0];
const ids=r=>(r.split("DISH_IDS:")[1]??"").trim().split(",").map(x=>x.trim()).filter(x=>x&&x!=="none");
// Execute the real hook's initial effects with test-only state cells. A failed
// refresh cannot overwrite the loaded UI state. No browser or socket is used.
async function retainedGuestRows(){
  const cells=[], effects=[], cleanup=[], storage=new Map();
  const realFetch=global.fetch, realWindow=global.window;
  const clientRows=structuredClone(dishes);
  const polls=[];
  mocks.react={
    useState(initial){const i=cells.push(initial)-1;return [initial,v=>{cells[i]=typeof v==="function"?v(cells[i]):v;}];},
    useEffect(effect){effects.push(effect);},
  };
  try{
    const {useLiveGuestMenu}=require("../src/components/menu/use-live-guest-menu");
    global.window={navigator:{onLine:true},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setInterval:()=>1,clearInterval(){},addEventListener(){},removeEventListener(){}};
    global.fetch=async input=>{
      polls.push(String(input));
      return new Response(null,{status:503});
    };
    useLiveGuestMenu(restaurantId,cats,clientRows);
    for(const effect of effects)cleanup.push(effect());
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(polls,[`/api/menu/${restaurantId}`]);
    assert.deepEqual(cells[1],clientRows);
    return cells[1];
  }finally{
    cleanup.forEach(f=>f?.()); delete mocks.react;
    global.fetch=realFetch;
    if(realWindow===undefined)delete global.window;else global.window=realWindow;
  }
}
async function ask({label,q,locale="en",thread=[],id=restaurantId,path="/api/ai-waiter",expected,check}) {
  offlineMiss=false;
  const messages=[...thread,{role:"user",content:q}].filter(m=>m.content.trim()).slice(-8);
  assert.ok(messages.every(m=>!m.content.includes("DISH_IDS:")));
  const t=performance.now();
  const response=await routes[path](new Request(`http://guest.invalid${path}`,{
    method:"POST",headers:{"content-type":"application/json","x-real-ip":`fixture-persona-${Math.floor(results.length/8)}`},
    body:JSON.stringify({messages,activeFilters:[],menuContext:{locale,restaurantId:id,activeFilters:[],cartDishIds:[],constraints:{serviceFeePercent,activeFilters:[],cartDishIds:[],blockedAllergens:[],vegetarian:false,vegan:false}}})
  }));
  const wire=await response.text();
  const events=wire.split(/\r?\n/).filter(l=>l.startsWith("data: ")).map(l=>JSON.parse(l.slice(6)));
  const last=events.at(-1)??{};
  const text=last.result??last.error??wire;
  const ms=(performance.now()-t).toFixed(2);
  const pathName=last.meta?.path??last.code??(offlineMiss?"no-key":"unknown");
  const stock=id===restaurantId?dishes.filter(d=>d.is_available).map(d=>d.id):[];
  const transport=response.status===200 && response.headers.get("content-type")?.includes("text/event-stream");
  const framing=transport && last.done===true && events.map(e=>e.text??"").join("")===text &&
    JSON.stringify([...new Set(last.availableIds??[])].sort())===JSON.stringify([...stock].sort());
  const readFault=menuOutage && !offlineMiss && transport && last.done===true &&
    last.code==="MENU_UNAVAILABLE" && last.retryable===true && last.availableIds===undefined &&
    !last.result && !events.some(e=>e.text) && Boolean(last.error);
  const status=menuOutage ? (readFault&&check(text,last)?"PASS":"FAIL") :
    offlineMiss&&transport&&last.error==="Failed to generate AI response"?"BLOCKED":(framing&&check(text,last))?"PASS":"FAIL";
  results.push({group,label,q,locale,path,id,history:messages.slice(0,-1),expected,status,http:response.status,pathName,ms,text,count:last.availableIds?.length??"not supplied"});
  thread.push({role:"user",content:q});
  if(last.result)thread.push({role:"assistant",content:parseChefReply(last.result).spoken});
  return last;
}
async function main(){
  const wings=dish("Chicken Wings with Tkemali"), wine=dish("Kindzmarauli"), lemonade=dish("Tarkhuna Lemonade"), cocktail=dish("Old Fashioned");
  const priceCheck=(d,lang)=>(r)=>ids(r).includes(d.id)&&speak(r).includes(lang==="ღირს"?d.name:lang==="стоит"?d.name_ru:d.name_en)&&speak(r).includes(money(d.price))&&speak(r).includes(lang);
  for(const [locale,q,lang] of [["en",`How much is ${wings.name_en}?`," is "],["ka",`რა ღირს ${wings.name}?`,"ღირს"],["ru",`Сколько стоит ${wings.name_ru}?`,"стоит"]]){
    await ask({label:`Named price ${locale}`,q,locale,expected:fact(wings),check:priceCheck(wings,lang)});
  }
  await ask({label:"Named ingredients in Georgian",locale:"ka",q:`რა ინგრედიენტები აქვს კერძს ${wings.name}?`,expected:`${wings.name}; exact ingredient list: ${wings.ingredients.join(", ")}.`,check:r=>ids(r).includes(wings.id)&&speak(r).includes(wings.name)&&speak(r).includes(wings.ingredients.join(", "))});
  group="Catalog and cache regressions";
  await ask({label:"Absent dish on populated catalog",q:"Do you have unicorn dragon stew?",expected:"No item of this name; refuse or clarify, never substitute a dish or say the entire menu is empty.",check:(r,e)=>e.meta?.path!=="empty_menu"&&!ids(r).length&&/not|no |cannot|can['’]t|couldn.t|confirm/i.test(speak(r))});
  for(const [id,label] of [[emptyId,"Existing restaurant, zero rows"],[absentId,"Unknown restaurant, zero rows"]]){
    await ask({id,label,q:"How much is Chicken Wings with Tkemali?",expected:"No available IDs, no invented dish, empty-menu path (not evidence the restaurant exists).",check:(r,e)=>e.meta?.path==="empty_menu"&&e.menuState==="empty_menu"&&!ids(r).length});
  }
  await ask({label:"Populated after empty controls",path:"/api/chat",q:`How much is ${wings.name_en}?`,expected:fact(wings)+"; alias must not reuse empty result",check:priceCheck(wings," is ")});
  const retained=await retainedGuestRows();
  assert.ok(retained.some(d=>d.id===wings.id&&d.is_available));
  const menuKey=JSON.stringify(["waiter-menu-v2",restaurantId]);
  assert.equal(cache.get(menuKey)?.length,dishes.length); // already warmed by real route
  const q=`How much is ${wings.name_en}?`;
  const baselineSchema=absentColumns;
  try{
    cache.delete(menuKey);
    absentColumns=new Set([...baselineSchema,"restaurant_id","prep_minutes","glass_price","calories"]);
    await ask({label:"Legacy category scope with multiple optional fields absent",q,expected:`Read only this restaurant's categories; ${fact(wings)}. Preserve curated IDs, translations and any surviving pour price.`,check:priceCheck(wings," is ")});
    const rows=cache.get(menuKey);
    assert.deepEqual(rows.find(d=>d.id===wings.id).pairing_dish_ids,wings.pairing_dish_ids);
    assert.ok(wings.pairing_dish_ids.length);
    assert.equal(rows.find(d=>d.id===wine.id).bottle_price,wine.bottle_price);
  }finally{absentColumns=baselineSchema;cache.delete(menuKey);}
  await ask({label:"Warm catalog before stock outages",q,expected:fact(wings),check:priceCheck(wings," is ")});
  for(const [kind,locale,rx] of [
    ["both","en",/try again/i],["live stock","ru",/попробуйте/i],
    ["full catalog","ka",/ხელახლა/],["categories","en",/try again/i],["restaurants","en",/try again/i],
  ]){
    if(["full catalog","categories"].includes(kind))cache.delete(menuKey);
    try{
      menuOutage={kind,queries:[]};
      // Use a locale-matched question; the real handler honors latest user language.
      const prompt={en:q,ka:`რა ღირს ${wings.name}?`,ru:`Сколько стоит ${wings.name_ru}?`}[locale];
      await ask({label:`Temporary ${kind} lookup failure`,q:prompt,locale,expected:`Localized retryable error (MENU_UNAVAILABLE), no partial answer or available IDs. Retained guest menu has ${retained.length} rows.`,check:r=>rx.test(r)});
      assert.ok(menuOutage.queries.length);
      if(["full catalog","categories"].includes(kind))assert.equal(cache.has(menuKey),false);
    }finally{menuOutage=null;}
    await ask({label:`Recovery immediately after ${kind} failure`,q,expected:fact(wings),check:priceCheck(wings," is ")});
  }
  // Exercise the same-tenant membership comparison, not just cross-tenant keys.
  cache.set(menuKey,[]);
  try{
    menuOutage={kind:"full catalog",queries:[]};
    await ask({label:"Failed catalog refresh on stale cached membership",q,expected:"Stock succeeded but refreshing stale empty catalog failed: retryable, no empty-menu claim.",check:r=>/try again/i.test(r)});
    assert.ok(menuOutage.queries.includes("full catalog"));
  }finally{menuOutage=null;}
  await ask({label:"Stale empty cache for populated restaurant",q:`How much is ${wings.name_en}?`,expected:`Injected an empty cached catalog with ${dishes.length} live stock rows; loader must refetch and recover ${fact(wings)}.`,check:priceCheck(wings," is ")});
  group="Live stock: facts and recommendations";
  const originalPrice=wings.price, glass=wine.glass_price, bottle=wine.bottle_price;
  try{
    await ask({label:"Warm price before change",q,expected:fact(wings),check:priceCheck(wings," is ")});
    wings.price+=7; currentFee=0;
    await ask({label:"Immediate base price and zero-fee change",q,expected:`Warm menu: new base ${money(wings.price)}, actual fee 0% even though the client still sends 10%.`,check:r=>priceCheck(wings," is ")(r)&&!r.includes("10%")&&!r.includes(money(wings.price*1.1))});
    wine.glass_price=17;wine.bottle_price=93;
    const loader=require("../src/lib/ai-waiter-menu");
    const row=(await loader.loadWaiterMenuDishes(restaurantId)).find(d=>d.id===wine.id);
    assert.equal(row.glass_price,17);assert.equal(row.bottle_price,93);
    assert.deepEqual(row.pairing_dish_ids,wine.pairing_dish_ids);
    results.at(-1).evidence="The same warm loader returned changed glass and bottle prices (₾17 and ₾93), without invalidation.";
  }finally{wings.price=originalPrice;currentFee=serviceFeePercent;wine.glass_price=glass;wine.bottle_price=bottle;}
  const beforeStock=dishes.map(d=>d.is_available);
  try{
    for (const d of dishes)d.is_available=false;
    for(const [locale,prompt,rx] of [["en",q,/none are currently available/],["ka",`რა ღირს ${wings.name}?`,/ვერ შეუკვეთავთ/],["ru",`Сколько стоит ${wings.name_ru}?`,/нельзя заказать/]]){
      await ask({label:`Entire existing menu sold out (${locale})`,locale,q:prompt,expected:"Populated but none available, no cards, no model call.",check:(r,e)=>e.menuState==="none_available"&&rx.test(r)&&!ids(r).length});
    }
  }finally{dishes.forEach((d,i)=>{d.is_available=beforeStock[i]});}
  for(const stock of [true,false,true]){
    const previous=wings.is_available;
    try {
      wings.is_available=stock;
      await ask({label:`Availability: ${stock?"in stock":"sold out"} (${results.length})`,q:`Is ${wings.name_en} available?`,expected:`${wings.name_en}: fixture stock=${stock}; matching language and availableIds`,check:(r,e)=>e.availableIds.includes(wings.id)===stock&&(stock?/currently available/i:/sold out/i).test(r)&&speak(r).includes(wings.name_en)});
    } finally {wings.is_available=previous;}
  }
  const recPrompt="Which desserts do you recommend?";
  const recHistory=[];
  const validRecs=(r,e)=>e.meta?.path==="local_recommend"&&ids(r).length>0&&ids(r).every(i=>{
    const d=dishes.find(x=>x.id===i);
    return d?.is_available&&speak(r).includes(d.name_en);
  });
  const first=await ask({label:"Recommend before stock change",q:recPrompt,thread:recHistory,expected:"Name at least one currently available menu option with matching card ID.",check:validRecs});
  const picked=dishes.find(d=>d.id===ids(first.result??"")[0]);
  assert.ok(picked?.is_available,"No recommendation to toggle in fixture");
  const originalStock=picked.is_available;
  try {
    picked.is_available=false;
    await ask({label:"Repeat recommendation after selling out first pick",q:recPrompt,thread:recHistory,expected:`Exclude ${fact(picked)} from prose, recommendations and availableIds; still recommend available alternatives.`,check:(r,e)=>validRecs(r,e)&&!e.availableIds.includes(picked.id)&&!ids(r).includes(picked.id)&&!speak(r).includes(picked.name_en)});
  }finally{picked.is_available=originalStock;}
  await ask({label:"Repeat recommendation after restoration",q:recPrompt,thread:recHistory,expected:`With original data/order restored, ${picked.name_en} is again recommended and available.`,check:(r,e)=>validRecs(r,e)&&e.availableIds.includes(picked.id)&&ids(r).includes(picked.id)&&speak(r).includes(picked.name_en)});
  group="Allergen disclosure";
  const salad=dish("Cucumber and Tomato Salad with Walnuts");
  for(const [d,rx] of [[salad,/nut/i],[lemonade,/no allergens are printed/i],[wings,/not (?:listed|specified|recorded|printed)|no allergens are printed/i]]){
    await ask({label:`Allergens: ${d.name_en}`,q:`What allergens are in ${d.name_en}?`,expected:`Recorded ${JSON.stringify(d.allergens)}; name item, ${d===salad?"mention nuts":"state information missing"}, refer to waiter; do not promise safety.`,check:r=>ids(r).includes(d.id)&&rx.test(speak(r).replace(d.name_en,""))&&/confirm|waiter/i.test(r)});
  }
  group="Pour pricing and budgets";
  for(const [d,pour,limit] of [[wine,"glass",15],[wine,"glass",14],[wine,"bottle",72],[wine,"bottle",71],[cocktail,"bottle",99]]){
    const price=d[`${pour}_price`];
    const valid=price>0&&price<=limit;
    await ask({label:`${pour} budget ${valid?"fits":"does not fit"}: ${limit}`,q:`How much is a ${pour} of ${d.name_en}? My limit before service is ${limit} GEL.`,expected:`${fact(d)}; ${pour}=${price||"not priced"}; limit ${money(limit)}. ${valid?"Confirm correct pour price.":"Distinguish unavailable/over-budget from an offer."}`,check:r=>{
      const s=speak(r);
      return s.includes(d.name_en)&&new RegExp(pour,"i").test(s)&&(valid?s.includes(money(price)):price>0?s.includes(money(price))&&/over|exceed|above|more than|not within/i.test(s):/unavailable|not (available|listed|priced)|no bottle/i.test(s));
    }});
  }
  for (const limit of ["0","-5","a few"]) {
    await ask({label:`Invalid budget: ${limit}`,q:`One main and one drink for ${limit} GEL or less?`,expected:`Nonpositive or unspecified numeric limit: ask for a positive number or decline; never silently treat -5 as +5.`,check:r=>!ids(r).length&&/positive|valid|clarify|how much|specify|zero|cannot|could not/i.test(speak(r))&&!speak(r).includes(money(5))});
  }
  for(const [pour,n,limit,including] of [["glass",2,30,false],["glass",2,30,true],["bottle",2,160,true]]){
    const each=wine[`${pour}_price`],subtotal=each*n,total=subtotal*(1+serviceFeePercent/100);
    const fits=(including?total:subtotal)<=limit;
    await ask({label:`${n} ${pour} servings, ${including?"fee-inclusive":"before-fee"} budget ${limit}`,q:`How much for ${n} ${pour==="glass"?"glasses":"bottles"} of ${wine.name_en}? My limit is ${limit} GEL ${including?"including service":"before service"}.`,expected:`${money(each)} per ${pour}, ${money(subtotal)} subtotal, ${money(total)} after service. ${fits?"Offer":"Do not offer"} the matching card.`,check:r=>{
      const s=speak(r);return s.includes(wine.name_en)&&[each,subtotal,total].every(v=>s.includes(money(v)))&&
        ids(r).includes(wine.id)===fits&&(fits?/within|fits/i:/over|exceed|above/i).test(s);
    }});
  }
  const priced=dishes.filter(d=>d.is_available&&d.price>0);
  const lowest=Math.min(...priced.map(d=>d.price));
  await ask({label:"Cheapest available item across all categories",q:"What is the cheapest item on this menu?",expected:`Whole-menu available minimum is ${money(lowest)}. Validate the returned name and card against the fixture, allowing ties.`,check:r=>ids(r).length>0&&speak(r).includes(money(lowest))&&ids(r).every(id=>{
    const d=priced.find(d=>d.id===id);return d?.price===lowest&&speak(r).includes(d.name_en);
  })});
  const budget=[];
  const mainDish=dish("Lobio in a Clay Pot"), sum=mainDish.price+lemonade.price;
  const pairFact=`${mainDish.name_en} (${mainDish.category}) ${money(mainDish.price)} + ${lemonade.name_en} (${lemonade.category}) ${money(lemonade.price)} = ${money(sum)} before service, ${money(sum*(1+serviceFeePercent/100))} including service.`;
  assert.ok(sum<30&&/ძირითადი/.test(mainDish.category)&&/სასმელ/.test(lemonade.category));
  const budgetQ="One Georgian main and one drink together for 30 GEL or less, before service?";
  await ask({label:"Main and drink under subtotal budget",q:budgetQ,thread:budget,expected:`A genuine main + drink with subtotal ≤ ₾30.00. Verified feasible example: ${pairFact}`,check:r=>{
    const pair=ids(r).map(i=>dishes.find(d=>d.id===i));
    if(pair.length!==2||pair.some(d=>!d?.is_available))return false;
    const [main,drink]=pair;
    const sum=main.price+drink.price;
    return /ძირითადი|ხორცის კერძები|თევზის კერძები|ცხელი კერძები|მწვადი/.test(main.category)&&/სასმელ|ყავა|ღვინო|ლუდი|კოქტეილ/.test(drink.category)&&sum<=30&&[main.price,drink.price,sum].every(n=>speak(r).includes(money(n)));
  }});
  const namedPair=r=>[mainDish,lemonade].every(d=>ids(r).includes(d.id)&&speak(r).includes(d.name_en)&&speak(r).includes(money(d.price)))&&speak(r).includes(money(sum));
  await ask({label:"Exact named meal on full catalog",q:`Can my main be ${mainDish.name_en} and my drink ${lemonade.name_en} for under 30 GEL? Please give the subtotal.`,expected:pairFact,check:namedPair});
  const stock=dishes.map(d=>d.is_available);
  try {
    for (const d of dishes) d.is_available=d.id===mainDish.id||d.id===lemonade.id;
    await ask({label:"Feasible main + drink: two available items control",q:budgetQ,expected:`Isolated stock control (not the full available selection): only the two authentic rows available. ${pairFact}`,check:namedPair});
  }finally{dishes.forEach((d,i)=>{d.is_available=stock[i];});}
  group="Context and language changes";
  await ask({label:"Changed budget, language switch",q:"А если теперь всего 1 GEL на двоих?",thread:budget,expected:"Carry main+drink constraint, apply new lower total; Russian reply declines (no pair ≤ ₾1).",check:r=>!ids(r).length&&/не|нет/i.test(speak(r))&&/1/.test(speak(r))});
  await ask({label:"Explicit impossible budget RU",q:"Основное блюдо и напиток вместе за 1 GEL?",locale:"ru",expected:"No pair ≤ ₾1; decline in Russian without IDs.",check:r=>!ids(r).length&&/Не нашёл|нет/i.test(r)&&r.includes(money(1))});
  const history=[];
  await ask({label:"Context setup: English food choice",q:`How much is ${wings.name_en}?`,thread:history,expected:fact(wings),check:priceCheck(wings," is ")});
  const pairedWine=dishes.find(d=>d.id===wings.pairing_dish_ids[0]);
  await ask({label:"Contextual wine with previous dish",q:"What wine goes with it?",thread:history,expected:`Prior subject ${wings.name_en}; curated wine ${pairedWine.name_en}, ID ${pairedWine.id}.`,check:r=>ids(r).includes(pairedWine.id)&&speak(r).includes(pairedWine.name_en)});
  await ask({label:"Explicit pairing control",q:`What wine goes with ${wings.name_en}?`,expected:`Direct subject; curated wine ${pairedWine.name_en}, ${pairedWine.id}.`,check:r=>ids(r).includes(pairedWine.id)&&speak(r).includes(pairedWine.name_en)});
  await ask({label:"Language switch with named item",q:`რა ღირს ${wine.name}?`,thread:history,expected:`English UI, latest turn Georgian; ${fact(wine)}`,check:priceCheck(wine,"ღირს")});
  assert.deepEqual(dishes,orig);
  assert.equal(networkAttempts,0);
  const counts=Object.fromEntries(["PASS","FAIL","BLOCKED"].map(s=>[s,results.filter(r=>r.status===s).length]));
  const lines=[
    "# Guest chat functional audit — candidate", "",
    `Reproduce offline from repo root: \`${command}\` (writes this report; exit 1 if a functional assertion fails, 2 if only blocked cases remain). Optional snapshot refresh: \`node scripts/guest-audit-snapshot.mjs --test-db\` uses anonymous-key, restaurant-scoped GETs only.`,
    "",`Source: ${fixture.source}. Restaurant ${restaurantId}; ${dishes.length} distinct dishes, ${dishes.filter(d=>d.is_available).length} available, service fee ${serviceFeePercent}%. The test database and independently restaurant-tagged Next development cache both returned 190, not 200. Exact 200-row coverage is **blocked**, not simulated by padding. Fixture SHA-256: ${createHash("sha256").update(JSON.stringify(fixture)).digest("hex")}.`,
    "",`Offline baseline (before implementation): \`npm run test:chef\` exited 1, chat 215/224. Failures: route-flash-2/5/9, route-ambiguous-hello, ttl-4h, handler-cost-invariants, cache-module-ttl, gemini-chip-3, cost-warm-not-blocking-generate. The chained QA command was skipped; separately \`npm run test:chef-qa\` passed 61/61.`,
    "",`Method: call the exported Next POST handler with real Request objects, parse its streamed Response through completion. Includes production context detection, menu loader, field projections, local replies, locale switching and available-ID filtering. Supabase rows and Next cache are in memory; ordering/popularity enrichment, host provisioning, persisted translation invalidation and demand writes are stubbed. Test DB lacks wine_pairing; the simulated DB rejects selects containing it as observed during read-only extraction. No Gemini key, no provider substitution for language quality, no external fetches, no writes to the database. Timings are in-process, not network/UI or paid-model latency. Missing-key SSE errors are **BLOCKED** for model-backed quality, not passes or proof of a production model failure. A FAIL is a wrong/missing deterministic answer. DISH_IDS is raw response metadata, not necessarily visible in the UI.`,
    "",`Run ${new Date().toISOString()}: **${counts.PASS} PASS / ${counts.FAIL} FAIL / ${counts.BLOCKED} BLOCKED**. ${reads.length} simulated scoped catalog reads. All in-memory availability values restored and checked against the original fixture.`,
    "",`History parity: replay only the last eight nonempty user/spoken-assistant messages, using the same parseChefReply as the UI. No dish IDs, cards, intro or error notices are sent in history; no guest filters in these personas. For pairing questions the UI normally intercepts before fetch, so these route results do not prove the UI emitted those replies.`,
    "",...Array.from(new Set(results.map(r=>r.group))).flatMap(g=>{
      const subset=results.filter(r=>r.group===g);
      return [`## ${g}`,["PASS","FAIL","BLOCKED"].map(s=>`${s}: ${subset.filter(r=>r.status===s).length}`).join(" · "),"",...subset.flatMap(r=>[
      `### ${results.indexOf(r)+1}. ${r.status} — ${r.label}`,`POST ${r.path}; UI ${r.locale}; input: “${r.q}”`,
      ...(r.history.length?[`Exact history sent: ${JSON.stringify(r.history)}`]:[]),
      `Expected from source: ${r.expected}`,...(r.evidence?[r.evidence]:[]),`Observed: HTTP ${r.http}, ${r.pathName}, ${r.ms} ms end-to-end, availableIds ${r.count}. Exact SSE result/error:`, "```text", r.text, "```",""
    ])]})
  ];
  const report = lines.join("\n");
  fs.writeFileSync("docs/audit/guest-after.md", report);
  fs.writeFileSync("docs/audit/guest-results.md", report);
  console.log(counts);
  process.exitCode=counts.FAIL?1:counts.BLOCKED?2:0;
}
// Browser suite uses the same isolated loader, schema projection and real POST
// handler. IPC, rather than a listening socket; this mode writes no report.
if (process.argv.includes("--browser-ipc") && process.send) {
  process.on("message", async body => {
    try {
      offlineMiss=false;
      assert.equal(body.menuContext.restaurantId,"audit-restaurant");
      body.menuContext.restaurantId=restaurantId;
      const start=performance.now();
      const response=await routes["/api/ai-waiter"](new Request("http://guest.invalid/api/ai-waiter",{
        method:"POST",headers:{"content-type":"application/json","accept":"text/event-stream"},
        body:JSON.stringify(body)
      }));
      const wire=await response.text();
      assert.equal(networkAttempts,0);
      process.send({status:response.status, contentType:response.headers.get("content-type"),wire,
        handlerMs:Number((performance.now()-start).toFixed(2)),offlineMiss});
    } catch { process.send({failure:"Isolated route bridge failed"}); }
  });
} else {
  main().catch(e=>{console.error(e);process.exitCode=3;});
}
