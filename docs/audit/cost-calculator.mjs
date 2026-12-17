// Offline; change cost-assumptions.json and rerun from any working directory.
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import assert from "node:assert/strict";
const loc=n=>new URL("./"+n,import.meta.url), read=n=>JSON.parse(readFileSync(loc(n),"utf8"));
const a=read("cost-assumptions.json"),turns=read("cost-turns.json");
const components=existsSync(loc("cost-components.json"))?read("cost-components.json"):{};
const frac=n=>assert.ok(Number.isFinite(n)&&n>=0&&n<=1);
for(const weights of [a.sessionSharesByLength,a.messageShares]){
  for(const n of Object.values(weights))frac(n);
  assert.ok(Math.abs(Object.values(weights).reduce((s,n)=>s+n,0)-1)<1e-10);
}
frac(a.explicitHitShareOfPrimary);
for(const n of [...Object.values(a.rateUSDperM).flatMap(Object.values),...Object.values(a.cacheCreatesPerRestaurantPerDay),a.fullUncachedRetryPerPrimary,a.billedOutputMultiplier,a.cacheHoursPerCreate,a.monthDays,...a.restaurants,...a.dailyVolumes])assert.ok(Number.isFinite(n)&&n>=0);
const mean=arr=>arr.reduce((s,n)=>s+n,0)/arr.length;
const csv=(name,rows)=>{
 const quote=v=>`"${String(typeof v==="number"?Number(v.toFixed(12)):(v??"")).replaceAll('"','""')}"`;
 const keys=Object.keys(rows[0]);writeFileSync(loc(name),[keys,...rows.map(r=>keys.map(k=>r[k]))].map(row=>row.map(quote).join(",")).join("\n")+"\n");
};
const per=turns.map(t=>{
 const c=components[t.turn]?.counts??{};
 const prefix=Math.min(t.input,(c.rules??t.system_est)+(c.menu_index_or_lite_notice??0));
 const rate=a.rateUSDperM[t.path]??a.rateUSDperM.lite;
 const cached=Math.min(t.input,t.cached+(prefix-t.cached)*a.explicitHitShareOfPrimary);
 const out=t.output*a.billedOutputMultiplier;
 const inputUSD=((t.input-cached)*rate.input+cached*rate.cached)/1e6;
 const outputUSD=out*rate.output/1e6;
 const retryUSD=t.gen*a.fullUncachedRetryPerPrimary*((t.input+a.explicitHitShareOfPrimary*(c.cards_and_constraints??t.cards_est))*rate.input+out*rate.output)/1e6;
 return {...t,...c,prefix,expected_cached:cached,inputUSD,outputUSD,retryUSD,expected_calls:t.gen*(1+a.fullUncachedRetryPerPrimary),perTurnUSD:inputUSD+outputUSD+retryUSD};
});
csv("cost-turns.csv",per.map(t=>({...Object.fromEntries(["rules","menu_index_or_lite_notice","cards_and_constraints","prior_chat","guest"].map(k=>[k,0])),...t})));
const sum=(rows,k)=>rows.reduce((s,t)=>s+t[k],0);
const sessions=[1,3,6].map(n=>{const rs=per.slice(0,n);return {guestMessages:n,local:n-sum(rs,"gen"),calls:sum(rs,"gen"),input:sum(rs,"input"),output:sum(rs,"output"),cached:sum(rs,"cached"),retries:sum(rs,"retries"),usd:sum(rs,"perTurnUSD"),usdEach:sum(rs,"perTurnUSD")/n};});
csv("cost-sessions.csv",sessions);
const sessionMean=key=>sessions.reduce((s,t)=>s+a.sessionSharesByLength[t.guestMessages]*t[key],0);
const primaryCost=kind=>mean(per.filter(t=>t.path===kind).map(t=>t.perTurnUSD));
const messageUSD=a.messageShares.lite*primaryCost("lite")+a.messageShares.flash*primaryCost("flash");
const dayStorage=Object.entries(a.cacheCreatesPerRestaurantPerDay).reduce((s,[kind,n])=>s+n*a.cacheHoursPerCreate*mean(per.filter(t=>t.path===kind).map(t=>t.prefix))*a.rateUSDperM[kind].storagePerHour/1e6,0);
const matrix=[];
for(const restaurants of a.restaurants)for(const daily of a.dailyVolumes){
 const volume=restaurants*daily*a.monthDays,storageUSD=restaurants*a.monthDays*dayStorage;
 const row={restaurants,perRestaurantDaily:daily,monthlyUnits:volume,storageUSD};
 for(const s of sessions)row[`USD_if_${s.guestMessages}msg_sessions_per_day`]=volume*s.usd+storageUSD;
 row.USD_if_weighted_sessions_per_day=volume*sessionMean("usd")+storageUSD;
 row.USD_if_mixed_guest_messages_per_day=volume*messageUSD+storageUSD;
 row.mixed_expected_model_attempts=volume*(1-a.messageShares.local)*(1+a.fullUncachedRetryPerPrimary);
 matrix.push(row);
}
csv("cost-monthly.csv",matrix);
console.log({sessions,weightedSessionUSD:sessionMean("usd"),meanMessages:sessionMean("guestMessages"),messageUSD,matrix:matrix.map(r=>[r.restaurants,r.perRestaurantDaily,r.USD_if_weighted_sessions_per_day,r.USD_if_mixed_guest_messages_per_day])});
