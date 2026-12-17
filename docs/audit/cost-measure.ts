// Offline by default. From repo root: npx --no-install tsx docs/audit/cost-measure.ts
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {loadEnvConfig} from "@next/env";
import {buildCacheableChefSystemPrompt, buildChefTurnPrompt, extractHistoryDishIds, pickFocusedDishes, type AssistantDish} from "../../src/lib/ai-assistant";
import {buildLocalChefPairingReply,buildLocalChefFactReply,buildLocalChefConstraintReply,buildLocalChefCategoryReply,buildLocalChefRecommendReply,matchNamedDishForFact} from "../../src/lib/chef-local-facts";
import {routeChefModel} from "../../src/lib/chat-suggestions";
import {normalizeMenuTextList} from "../../src/lib/menu-list-normalize";
import {createHash} from "node:crypto";
const root="docs/audit/";
const fixture=JSON.parse(readFileSync(root+"cost-menu.json","utf8"));
const r=fixture.restaurant, fee=Number(r.service_fee_percent);
// The deployed schema lacks wine_pairing, so handler's first fallback drops both pairing columns.
const all:AssistantDish[]=fixture.dishes.map((d:AssistantDish)=>({...d,
  ingredients:normalizeMenuTextList(d.ingredients),allergens:normalizeMenuTextList(d.allergens),
  ...(!Object.hasOwn(d,"wine_pairing")?{pairing_dish_ids:null}:{}),
}));
const dishes=all.filter(d=>d.is_available!==false);
const prompts=[
  ["Plan a dinner for four who want to share a traditional meal.","Start with a shareable plate and finish with one main for each guest."],
  ["How much is Duck Breast with Cherry Sauce?",""],
  ["რომელი კერძი მზადდება ნელა და რატომ?","ნელი მომზადების შესახებ მიმტანს გადავამოწმებ."],
  ["Show me desserts.",""],
  ["What goes with Duck Breast with Cherry Sauce?",""],
  ["Recommend a festive lunch for friends who want contrasting textures.","I would choose dishes with contrasting textures from the menu."],
];
type Turn={role:"user"|"assistant",content:string};
type Observation={sha:string,input:number,cached:number,output:number,thoughts:number,spoken:string};
const file=root+"cost-observations.json";
const observations:Record<string,Observation>=existsSync(file)?JSON.parse(readFileSync(file,"utf8")):{};
const live=process.argv.includes("--live-once");
const countLive=process.argv.includes("--count-components-once");
const componentsFile=root+"cost-components.json";
const components:Record<string,{sha:string,counts:Record<string,number>}>=existsSync(componentsFile)?JSON.parse(readFileSync(componentsFile,"utf8")):{};
loadEnvConfig(process.cwd(),true,{info(){},error(){}});
let reserved=0,calls=0,countReserved=0,countCalls=0;
const estimate=(s:string)=>Math.ceil(Buffer.byteLength(s)/3.6); // component estimates, not official tokenization
async function main(){
 if(countLive){
   if(live || Object.keys(components).length || Object.keys(observations).length!==3 || Date.now()>Date.UTC(2027,0,1))throw Error("Requires completed matching generation receipts; no duplicate measurement");
   const prior=JSON.parse(readFileSync(root+"cost-live-reservation.json","utf8"));
   if(!(prior.reservedUSD>0 && prior.reservedUSD<=.75))throw Error("Missing sufficient unreserved budget");
   writeFileSync(root+"cost-count-reservation.json",JSON.stringify({maxUSD:.25}),{flag:"wx"});
 }
 if(live){
   if(Object.keys(observations).length || Date.now()>Date.UTC(2027,0,1) || !(process.env.GEMINI_API_KEY?.trim()||process.env.GOOGLE_API_KEY?.trim())) throw Error("No live run: receipt already present, rate expired, or no credential");
   writeFileSync(root+"cost-live-reservation.json",JSON.stringify({maxUSD:1,maxRequests:3,started:new Date().toISOString()}),{flag:"wx"});
 }
 const history:Turn[]=[], rows=[];
 for(const [idx,[message,mock]] of prompts.entries()){
   const locale=/[ა-ჰ]/.test(message)?"ka":"en";
   const h=history.slice(-7), priorIds=extractHistoryDishIds(h);
   const inp={message,dishes,locale,history:h,priorIds,serviceFeePercent:fee} as const;
   const pair=buildLocalChefPairingReply({...inp,dishes:fixture.dishes.filter((d:AssistantDish)=>d.is_available!==false)});
   const paths=[["local_pairing",pair],["local_fact",buildLocalChefFactReply({...inp,dishes:all})],["local_constraint",buildLocalChefConstraintReply(inp)],["local_category",buildLocalChefCategoryReply(inp)],["local_recommend",buildLocalChefRecommendReply(inp)]] as const;
   const local=paths.find(([,reply])=>!!reply);
   const route=routeChefModel(message), lite=route==="lite",model=lite?"gemini-3.5-flash-lite":"gemini-3.6-flash";
   const focused=(lite?matchNamedDishForFact(dishes,message):null);
   const cards=focused?[focused]:pickFocusedDishes(dishes,message,priorIds);
   const system=local?"":buildCacheableChefSystemPrompt(r.name,all,locale,{hostId:r.id,serviceFeePercent:fee,includeIndex:!lite});
   const turn=local?"":buildChefTurnPrompt(dishes,locale,{serviceFeePercent:fee,activeFilters:[],blockedAllergens:[],cartDishIds:[],noAlcohol:false},cards,{includeCartPairing:!lite,includeFilters:!lite,guestMessage:message});
   const previous=h.slice(-4);
   const contents=[...previous,{role:"user",content:message}].map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));
   const payload={systemInstruction:{parts:[{text:`${system}\n${turn}`}]},contents,generationConfig:{temperature:0.2,maxOutputTokens:lite?1024:1280,...(!lite?{thinkingConfig:{thinkingBudget:0}}:{})}};
   const encoded=JSON.stringify(payload),sha=createHash("sha256").update(encoded).digest("hex");
   let obs=observations[String(idx+1)];
   if(obs && obs.sha!==sha){
     console.warn(`Receipt payload changed for turn ${idx+1}; treating measured tokens as historical baseline only`);
     obs=undefined;
   }
   if(!local && countLive){
     const [rules,index]=system.split("\nLIVE MENU:\n");
     const segments={rules,menu_index_or_lite_notice:index,cards_and_constraints:turn,prior_chat:previous.map(p=>p.content).join("\n"),guest:message};
     const counts:Record<string,number>={};
     for(const [name,text] of Object.entries(segments)){
       if(!text){counts[name]=0;continue;}
       const body=JSON.stringify({contents:[{parts:[{text}]}]});
       const bound=(Buffer.byteLength(body)+1024)*(lite?.30:.75)/1e6;
       if(countCalls>=15||countReserved+bound>.25)throw Error("Hard component count budget stops request");
       countReserved+=bound;countCalls++;
       const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:countTokens`,{method:"POST",redirect:"error",headers:{"Content-Type":"application/json","x-goog-api-key":(process.env.GEMINI_API_KEY?.trim()||process.env.GOOGLE_API_KEY?.trim())!},body,signal:AbortSignal.timeout(15000)});
       if(!res.ok)throw Error(`countTokens HTTP ${res.status}; no retry`);
       const result=await res.json();if(!Number.isInteger(result.totalTokens))throw Error("Missing token count");
       counts[name]=result.totalTokens;
     }
     components[String(idx+1)]={sha,counts}; writeFileSync(componentsFile,JSON.stringify(components,null,2)+"\n");
   }
   if(!local && live){
     // Worst-case text tokens bounded by serialized UTF-8 bytes + 1024 framing tokens.
     // Even reserve the entire 65,536-token model output window, not just requested cap.
     const bound=((Buffer.byteLength(encoded)+1024)*(lite?.30:.75)+65536*(lite?2.5:3.75))/1e6;
     if(calls>=3 || bound+reserved>1)throw Error("Hard audit budget stops request");
     reserved+=bound;calls++;
     const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
       method:"POST",redirect:"error",headers:{"Content-Type":"application/json","x-goog-api-key":(process.env.GEMINI_API_KEY?.trim()||process.env.GOOGLE_API_KEY?.trim())!},
       body:encoded,signal:AbortSignal.timeout(55000)});
     if(!res.ok)throw Error(`Gemini HTTP ${res.status}; no retry`);
     const body=await res.json(), meta=body.usageMetadata;
     if(!meta?.promptTokenCount)throw Error("Missing usage; no retry");
     const text=(body.candidates?.[0]?.content?.parts??[]).filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text??"").join("");
     obs={sha,input:meta.promptTokenCount,cached:meta.cachedContentTokenCount??0,output:meta.candidatesTokenCount??0,thoughts:meta.thoughtsTokenCount??0,spoken:text.split(/DISH_IDS:/i)[0].trim()};
     observations[String(idx+1)]=obs; writeFileSync(file,JSON.stringify(observations,null,2)+"\n");
   }
   const spoken=String(local?.[1]??obs?.spoken??mock).split(/DISH_IDS:/i)[0].trim();
   const input=local?0:(obs?.input??estimate([system,turn,...contents.map(m=>m.parts[0].text)].join("\n")));
   const output=local?0:(obs?obs.output+obs.thoughts:150),cached=obs?.cached??0;
   rows.push({turn:idx+1,message,locale,path:local?.[0]??route,source:local?"local":obs?"provider_usage":"estimated",model:local?"":model,gen:local?0:1,retries:0,explicit_hits:0,cache_creates:0,cached,system_bytes:Buffer.byteLength(system),card_bytes:Buffer.byteLength(turn),history_bytes:local?0:Buffer.byteLength(previous.map(p=>p.content).join("\n")),guest_bytes:local?0:Buffer.byteLength(message),system_est:estimate(system),cards_est:estimate(turn),history_est:local?0:estimate(previous.map(p=>p.content).join("\n")),guest_est:local?0:estimate(message),focused:local?0:cards.length,input,output,thoughts:obs?.thoughts??0,usd:((input-cached)*(lite?.30:.75)+cached*(lite?.03:.075)+output*(lite?2.5:3.75))/1e6});
   history.push({role:"user",content:message},{role:"assistant",content:spoken});
 }
 console.log(rows.map(r=>({turn:r.turn,path:r.path,source:r.source,input:r.input,output:r.output,cached:r.cached,usd:r.usd})));
 writeFileSync(root+"cost-turns.json",JSON.stringify(rows,null,2)+"\n");
 if(live)writeFileSync(root+"cost-live-reservation.json",JSON.stringify({calls,reservedUSD:reserved,pricedUSD:rows.reduce((s,r)=>s+r.usd,0)},null,2)+"\n");
 if(countLive)writeFileSync(root+"cost-count-reservation.json",JSON.stringify({countCalls,conservativeInputReservationUSD:countReserved},null,2)+"\n");
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
