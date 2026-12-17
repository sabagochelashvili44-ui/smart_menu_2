const r = await fetch(
  "https://www.altatab.com/menu/altatab-demo/table/1?lang=ka&notice=1",
);
const t = await r.text();
console.log("status", r.status);
console.log("demo name", t.includes("AltaTab Demo"));
console.log(
  "salad",
  t.includes("Citrus Demo Salad") || t.includes("ციტრუსის სალათი"),
);
console.log("h1 not found", t.includes(">Restaurant not found<"));
