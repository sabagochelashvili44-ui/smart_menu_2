import assert from "node:assert/strict";
import test from "node:test";
import fixture from "../../docs/audit/cost-menu.json";
import type { AssistantDish } from "../../src/lib/ai-assistant";
import type { MenuLocale } from "../../src/lib/menu-copy";
import { buildLocalChefBudgetMenuReply, buildLocalChefCategoryReply, buildLocalChefConstraintReply, buildLocalChefFactReply } from "../../src/lib/chef-local-facts";
import { pickQuizDishes } from "../../src/lib/chat-suggestions";

const dishes: AssistantDish[] = fixture.dishes;
const fact = (message:string, locale:MenuLocale="en", rows=dishes) => buildLocalChefFactReply({message,locale,dishes:rows,serviceFeePercent:10}) ?? "";
const meal = (message:string, locale:MenuLocale="en", history:{role:string;content:string}[]=[]) => buildLocalChefConstraintReply({message,locale,dishes,serviceFeePercent:10,history}) ?? "";
const row = (n:string) => dishes.find(d=>d.name_en===n)!;
const ids = (s:string) => s.split("DISH_IDS: ")[1]?.split(",") ?? [];

for (const [locale, message, wanted] of [
  ["en","How much are two bottles of Kindzmarauli, including service?",["bottle","2 × ₾72.00","₾144.00","₾158.40"]],
  ["ru","Сколько стоят две бутылки Киндзмараули?",["бутылка","2 × ₾72.00","₾158.40"]],
  ["ka","რა ღირს ორი ჭიქა ქინძმარაული?",["ჭიქა","2 × ₾15.00","₾33.00"]],
  ["en","How much are three servings of Chicken Wings with Tkemali?",["3 × ₾18.00","₾59.40"]],
  ["en","How much are 2 Lobio in a Clay Pot?",["2 × ₾15.00","₾33.00"]],
] as const) test(message,()=>{
  const reply=fact(message,locale);
  for (const w of wanted) assert.ok(reply.includes(w),reply);
});
test("requested pour and fee basis determine affordability",()=>{
  const q = "How much is a glass of Kindzmarauli? My limit ";
  assert.match(fact(q+"before service is 15 GEL."),/Within budget/);
  assert.match(fact(q+"including service is 15 GEL."),/Over the budget limit.*₾15\.00\.\nDISH_IDS: none/);
  assert.match(fact("How much for a bottle of Old Fashioned?"),/bottle is not priced.*\nDISH_IDS: none/);
  assert.match(fact("How much are zero bottles of Kindzmarauli?"),/positive whole/);
  assert.match(fact("ელარჯი რა ღირს?", "ka"),/ღირს/);
});
test("unknown named price stays local and does not invent a category miss",()=>{
  const reply = fact("რა ღირს შემწვარი გოჭის?", "ka");
  assert.match(reply, /ვერ მოიძებნა/);
  assert.match(reply, /შემწვარი გოჭ/);
  assert.doesNotMatch(reply, /კატეგორიის კერძი/);
  assert.deepEqual(ids(reply), ["none"]);
  assert.match(fact("How much is unicorn dragon stew?"), /can't find/);
});
test("open cash budget builds a main-led meal within the fee-inclusive limit",()=>{
  const reply = buildLocalChefBudgetMenuReply({
    message: "100 ლარი მაქვს და შემომთავაზე მენიუ",
    dishes,
    locale: "ka",
    serviceFeePercent: 10,
  }) ?? "";
  const picked = ids(reply).map((id) => dishes.find((dish) => dish.id === id)).filter(Boolean);
  assert.ok(picked.length >= 1, reply);
  assert.ok(picked.some((dish) => /ძირითად|გრილი|პასტა|^პიცა$|თევზი|ხაჭაპურ|ხინკალ/i.test(`${dish?.category ?? ""}`)), reply);
  assert.doesNotMatch(reply, /მჭადი|მარტინი|ესპრესო/);
  const total = Number((reply.match(/ჩათვლით ₾(\d+(?:\.\d+)?)/) ?? [])[1]);
  assert.ok(total > 0 && total <= 100, reply);
});
test("hearty meat quiz prefers plated mains over cornbread",()=>{
  const picked = pickQuizDishes(
    dishes.map((dish) => ({
      id: String(dish.id),
      name: dish.name,
      description: dish.description ?? "",
      price: Number(dish.price) || 0,
      allergens: dish.allergens ?? null,
      is_available: dish.is_available !== false,
      category: dish.category ?? "",
    })),
    { vegetarian: false, hearty: true },
    { blockedAllergens: [], vegan: false, vegetarian: false },
    undefined,
    10,
  );
  assert.equal(picked.length, 2);
  assert.ok(picked.every((dish) => dish.name !== "მჭადი"), picked.map((dish) => dish.name).join(", "));
});
test("exact absent versus recorded stock; never substitute for a partly matching name",()=>{
  for (const [locale,q] of [["en","Do you have unicorn dragon stew?"],["en","Do you have dragon Kindzmarauli?"],["ru","У вас есть суп из дракона?"],["ka","დრაკონის წვნიანი გაქვთ?"]] as const)
    assert.deepEqual(ids(fact(q,locale)),["none"]);
  const d=row("Kindzmarauli");
  assert.match(fact("Do you have Kindzmarauli?","en",[{...d,is_available:false}]),/sold out/);
  assert.equal(fact("Do you have vegetarian options?"),"");
});
test("recorded allergens in requested language; sentinels must not imply safety",()=>{
  for (const l of ["en","ru","ka"] as const) {
    const r=fact("What allergens are in Cucumber and Tomato Salad with Walnuts?",l);
    assert.match(r,l==="en"?/tree nuts/:l==="ru"?/орехи/:/თხილეული/);
    assert.match(fact("What allergens are in Chicken Wings with Tkemali?",l),l==="en"?/No allergens are printed/:l==="ru"?/не указаны/:/მითითებული არ არის/);
  }
  assert.match(fact("Ingredients in Chicken Wings with Tkemali?"),/chicken wings, tkemali, oil, garlic/i);
});
test("fit named courses at the subtotal and grand total; never swap over-budget or wrong-course items",()=>{
  const q="Can my main be Lobio in a Clay Pot and my drink Tarkhuna Lemonade for under 30 GEL? Please give the subtotal.";
  const r=meal(q); assert.deepEqual(ids(r),[row("Lobio in a Clay Pot").id,row("Tarkhuna Lemonade").id]); assert.match(r,/₾20.50/); assert.match(r,/₾22.55/);
  for(const changed of [q.replace("30 GEL","20.50 GEL"),q.replace("30 GEL","21 GEL including service"),q.replace("Lobio in a Clay Pot","Mchadi Cornbread"),q.replace("Tarkhuna Lemonade","unicorn soda")]) assert.deepEqual(ids(meal(changed)),["none"],changed);
});
test("positive budget and nearby context, including wire histories containing current message",()=>{
  for(const b of ["-5","0","a few"]) assert.match(meal(`One main and one drink for ${b} GEL or less?`),/positive numeric budget.*\nDISH_IDS: none/);
  const q="One Georgian main and one drink together for 30 GEL or less, before service?";
  const r=meal(q); assert.match(dishes.find(d=>d.id===ids(r)[0])?.category ?? "",/ქართული ძირითადი/);
  const follow="А если теперь всего 1 GEL на двоих?";
  const history=[{role:"user",content:q},{role:"assistant",content:r},{role:"user",content:follow}];
  assert.match(meal(follow,"ru",history),/основное блюдо и напиток.+₾1\.00.*\nDISH_IDS: none/);
  assert.equal(meal(follow,"ru",[{role:"user",content:q},{role:"user",content:"Which desserts?"}]),"");
});
test("category checks never promote food merely mentioning wine to the wine list",()=>{
  const r=buildLocalChefCategoryReply({message:"Show me wines",locale:"en",dishes})!;
  for(const id of ids(r)) assert.match(dishes.find(d=>d.id===id)?.category ?? "",/ღვინ/);
  assert.deepEqual(ids(meal("Show me bottles of wine under 5 GEL")),["none"]);
  const wines=ids(meal("Show me glasses of wine under 15 GEL"));
  assert.ok(wines.length);
  for(const id of wines) {
    const d=dishes.find(d=>d.id===id)!;
    assert.match(d.category ?? "",/ღვინ/); assert.ok(d.glass_price && d.glass_price<15);
  }
});
test("meal budgets count actual bottles and units rather than one canonical glass",()=>{
  const rows = [row("Lobio in a Clay Pot"),row("Kindzmarauli")];
  const request = (limit:number)=>buildLocalChefConstraintReply({message:`One Georgian main and two bottles of wine together for ${limit} GEL or less including service`,dishes:rows,locale:"en",serviceFeePercent:10})!;
  assert.deepEqual(ids(request(170)),["none"]);
  const r=request(180);
  assert.match(r,/2 × ₾72.00/); assert.match(r,/₾159.00/); assert.match(r,/₾174.90/);
});
test("menu-wide comparisons rank all available rows; distinguish flags from measured popularity",()=>{
  const rows:AssistantDish[]=Array.from({length:15},(_,i)=>({id:`dish-${i}`,name:`Dish ${i}`,price:i+2,prep_minutes:i+2,order_count:i}));
  rows.push({id:"sold",name:"Sold",price:1000,prep_minutes:999,order_count:1000,is_available:false});
  for(const q of ["What's the most expensive item?","Which takes the longest to cook?","Which is most popular?","რომელი კერძი მზადდება ნელა და რატომ?"]) assert.deepEqual(ids(fact(q,"en",rows)),["dish-14"]);
  assert.deepEqual(ids(fact("Which is cheapest?","en",rows)),["dish-0"]);
  assert.match(fact("Which is most popular?","en",dishes),/not list enough information/);
  assert.match(fact("Which is most popular?","en",[{name:"A",is_popular:true}]),/Marked popular/);
  assert.match(fact("Which dish cooks the slowest?"),/34 minutes.*Ghomi with Sulguni/);
});
