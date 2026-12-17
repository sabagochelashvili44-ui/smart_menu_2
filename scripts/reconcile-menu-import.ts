/** Offline only. Pass one or more local menu CSVs; never reads environment files. */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { parseTabularMenuFile } from "../src/lib/menu-import/parse-tabular";
import { stagedToCommitItem } from "../src/lib/menu-import/validate";
import { menuServings, normalizeDishPrices } from "../src/lib/menu-lane";
import fixture from "../docs/audit/fixtures/georgian-house-menu.json";

type Identity = { category: string; name: string; name_en: string | null };
const key = (d: Identity) => JSON.stringify([d.category, d.name, d.name_en]);
const fixtures = new Map(fixture.dishes.map(d => [key(d), d]));
assert.equal(fixtures.size, fixture.dishes.length, "ambiguous fixture identity");
if (!process.argv[2]) throw Error("Pass the local Georgian House CSV path(s).");
for (const file of process.argv.slice(2)) {
  const bytes = readFileSync(file);
  const staged = parseTabularMenuFile(Uint8Array.from(bytes).buffer, basename(file)).items;
  const commits = staged.map(stagedToCommitItem);
  const sources = new Map(commits.map(d => [key(d), d]));
  assert.equal(sources.size, commits.length, "ambiguous source identity");
  const sourceOnly = commits.filter(d => !fixtures.has(key(d)));
  const fixtureOnly = fixture.dishes.filter(d => !sources.has(key(d)));
  const differences: Record<string, number> = {};
  const pairingLinks = { sourceNames: 0, missingTarget: 0, multipleTargets: 0, linkedToCandidate: 0, notLinked: 0 };
  const count = (field: string) => { differences[field] = (differences[field] ?? 0) + 1; };
  for (const d of commits) {
    const snapshot = fixtures.get(key(d));
    if (!snapshot) continue;
    for (const name of d.pairing_names) {
      pairingLinks.sourceNames++;
      const candidates = fixture.dishes.filter(peer => peer.id !== snapshot.id &&
        [peer.name, peer.name_en, peer.name_ru].some(label => label?.toLocaleLowerCase("ka") === name.toLocaleLowerCase("ka")));
      if (!candidates.length) pairingLinks.missingTarget++;
      else if (candidates.length > 1) pairingLinks.multipleTargets++;
      if (candidates.some(peer => snapshot.pairing_dish_ids.includes(peer.id))) pairingLinks.linkedToCandidate++;
      else pairingLinks.notLinked++;
    }
    for (const field of ["price", "glass_price", "bottle_price"] as const) {
      if (normalizeDishPrices(d)[field] !== normalizeDishPrices(snapshot)[field]) count(field);
    }
    if (JSON.stringify(menuServings(d)) !== JSON.stringify(menuServings(snapshot))) count("offers");
    for (const field of ["description", "description_ru", "description_en", "name_ru",
      "is_available", "prep_minutes", "calories", "protein", "carbs", "fat", "ingredients", "allergens"] as const) {
      if (JSON.stringify(d[field]) !== JSON.stringify(snapshot[field])) count(field);
    }
  }
  console.log(JSON.stringify({
    source: basename(file), sha256: createHash("sha256").update(bytes).digest("hex"),
    parsed: staged.length, errors: staged.filter(d => d.errors.length).length,
    checked: staged.filter(d => d.include).length, available: commits.filter(d => d.is_available).length,
    fixture: fixtures.size, availableInFixture: fixture.dishes.filter(d => d.is_available).length,
    matched: commits.length - sourceOnly.length, differences, pairingLinks,
    sourceOnly: sourceOnly.map(d => d.name_en), fixtureOnly: fixtureOnly.map(d => d.name_en),
    trace: staged.filter(d => d.name_en === "Old Fashioned").map(d => ({
      sourceRow: d.sourceRow, cells: [d.price, d.glass_price, d.bottle_price],
      storage: normalizeDishPrices(stagedToCommitItem(d)), fixtureId: fixtures.get(key(d))?.id,
      offers: menuServings(d),
    })),
  }, null, 2));
}
