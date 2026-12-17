import { GoogleGenAI } from "@google/genai";
import { recordGeminiUsage } from "@/lib/ai-usage";
import {
  sanitizeStagedDescription,
  sanitizeStagedField,
} from "@/lib/menu-import/sanitize";
import { sanitizeRecipeCell } from "@/lib/menu-import/recipe-pairings";
import { createStagedItem } from "@/lib/menu-import/validate";
import type { StagedMenuItem } from "@/lib/menu-import/types";
import { requireTenantApi } from "@/lib/tenant";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 12 * 1024 * 1024;

const SYSTEM_PROMPT = `You extract restaurant menu data from PDF pages, menu photos, or plain text.
Return ONLY valid JSON:
{
  "items": [
    {
      "category": "string",
      "name": "string",
      "name_en": "" ,
      "name_ru": "",
      "description": "",
      "description_en": "",
      "description_ru": "",
      "price": "",
      "glass_price": "",
      "bottle_price": "",
      "prep_minutes": "",
      "ingredients": "",
      "allergens": "",
      "calories": "",
      "protein": "",
      "carbs": "",
      "fat": "",
      "lane": "food" | "bar" | "auto",
      "recipe": "",
      "pairings": "",
      "is_available": true,
      "confidence": 0.0-1.0,
      "needsReview": boolean,
      "notes": ""
    }
  ]
}

CRITICAL — NO HALLUCINATIONS:
- Extract ONLY what is explicitly written in the file. Never invent prices, calories, ingredients, allergens, prep time, or translations.
- If a field is missing, return "" (empty string) or omit it. Set needsReview=true when price/name/category is unclear or missing.
- description must be a SINGLE short string copied from the menu (or ""). Never repeat the same phrase. Never return an array.
- Prefer Georgian text when the menu is Georgian; keep authentic dish names unchanged.
- recipe: kitchen recipe only if explicitly listed. Format each line as "name | quantity | unit | cost | stock" (unit g, ml, or pcs). Never invent quantities.
- pairings: names of dishes/drinks listed as suggested together. Comma-separated names only, never invent.
- Wine/beer/cocktails/spirits → lane "bar"; fill glass_price/bottle_price only if shown.
- Food/dessert → lane "food"; use price only if shown.
- Group items under the nearest category heading.
- Skip page numbers, addresses, and decorative text.`;

function geminiKey() {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ""
  );
}

function asRecord(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function parseJsonPayload(text: string) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    }
    throw new Error("Gemini-მ ვალიდური JSON არ დააბრუნა.");
  }
}

function field(item: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    if (item[key] != null && String(item[key]).trim() !== "") {
      return item[key];
    }
  }
  return "";
}

function mapExtractedItems(parsed: unknown): StagedMenuItem[] {
  const root = asRecord(parsed);
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root?.items)
      ? root!.items
      : Array.isArray(root?.dishes)
        ? root!.dishes
        : [];

  const items: StagedMenuItem[] = [];
  for (const row of list) {
    const item = asRecord(row);
    if (!item) continue;
    const confidenceRaw = Number(item.confidence);
    const confidence = Number.isFinite(confidenceRaw)
      ? Math.min(1, Math.max(0, confidenceRaw))
      : null;
    const notes = sanitizeStagedField(item.notes ?? item.warning ?? "");
    items.push(
      createStagedItem({
        category: sanitizeStagedField(field(item, "category", "section")),
        name: sanitizeStagedField(field(item, "name", "title", "dish")),
        name_en: sanitizeStagedField(field(item, "name_en")),
        name_ru: sanitizeStagedField(field(item, "name_ru")),
        description: sanitizeStagedDescription(
          field(item, "description", "desc"),
        ),
        description_en: sanitizeStagedDescription(
          field(item, "description_en"),
        ),
        description_ru: sanitizeStagedDescription(
          field(item, "description_ru"),
        ),
        price: sanitizeStagedField(field(item, "price")),
        glass_price: sanitizeStagedField(field(item, "glass_price", "glass")),
        bottle_price: sanitizeStagedField(
          field(item, "bottle_price", "bottle"),
        ),
        prep_minutes: sanitizeStagedField(
          field(item, "prep_minutes", "prep", "minutes"),
        ),
        ingredients: sanitizeStagedField(field(item, "ingredients")),
        allergens: sanitizeStagedField(field(item, "allergens")),
        calories: sanitizeStagedField(field(item, "calories")),
        protein: sanitizeStagedField(field(item, "protein")),
        carbs: sanitizeStagedField(field(item, "carbs")),
        fat: sanitizeStagedField(field(item, "fat")),
        recipe: sanitizeRecipeCell(
          item.recipe ?? item.recipes ?? field(item, "recipe", "recipes"),
        ),
        pairings: sanitizeRecipeCell(
          item.pairings ??
            item.pairing ??
            item.companions ??
            field(item, "pairings", "pairing", "companions"),
        ),
        is_available: item.is_available !== false,
        lane:
          item.lane === "bar" || item.lane === "food" || item.lane === "auto"
            ? item.lane
            : "auto",
        confidence,
        needsReview:
          item.needsReview === true ||
          (confidence != null && confidence < 0.75),
        warnings: notes ? [notes] : [],
      }),
    );
  }
  return items;
}

export async function POST(request: Request) {
  const tenant = await requireTenantApi(["owner", "manager"]);
  if (!tenant.ok) return tenant.response;

  const key = geminiKey();
  if (!key) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY არ არის კონფიგურირებული სერვერზე." },
      { status: 500 },
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "ფაილი არ არის მითითებული." },
        { status: 400 },
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "ფაილის ზომა უნდა იყოს 1 ბაიტი – 12 MB." },
        { status: 400 },
      );
    }

    const mime = (file.type || "").toLowerCase();
    const nameLower = file.name.toLowerCase();
    const isText =
      mime.startsWith("text/") ||
      nameLower.endsWith(".txt") ||
      nameLower.endsWith(".md");
    const isPdf =
      mime === "application/pdf" || nameLower.endsWith(".pdf");
    const isImage = mime.startsWith("image/");
    if (!isText && !isPdf && !isImage) {
      return NextResponse.json(
        { error: "მხოლოდ PDF, სურათი ან ტექსტური ფაილი შეიძლება." },
        { status: 400 },
      );
    }

    const ai = new GoogleGenAI({ apiKey: key });
    const models = [
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
    ];

    let userParts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    >;

    if (isText) {
      const text = await file.text();
      userParts = [
        {
          text: `Extract every menu item from this plain text into the JSON schema.\n\n---\n${text.slice(0, 120_000)}`,
        },
      ];
    } else {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const base64 = Buffer.from(bytes).toString("base64");
      const inlineMime =
        mime ||
        (isPdf ? "application/pdf" : "image/jpeg");
      userParts = [
        {
          inlineData: {
            mimeType: inlineMime,
            data: base64,
          },
        },
        {
          text: "Extract every menu item from this file into the JSON schema. Do not invent missing fields.",
        },
      ];
    }

    let lastError = "მენიუს ამოღება ვერ მოხერხდა.";
    for (const model of models) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: userParts,
            },
          ],
          config: {
            systemInstruction: SYSTEM_PROMPT,
            temperature: 0,
            responseMimeType: "application/json",
          },
        });

        await recordGeminiUsage({
          restaurantId: tenant.restaurant.id,
          feature: "translate",
          model,
          response: res,
        });

        const text =
          typeof res.text === "string"
            ? res.text
            : String(
                (
                  res as {
                    candidates?: Array<{
                      content?: { parts?: Array<{ text?: string }> };
                    }>;
                  }
                ).candidates?.[0]?.content?.parts?.[0]?.text ?? "",
              );

        if (!text.trim()) {
          lastError = "ცარიელი პასუხი მოდელისგან.";
          continue;
        }

        const parsed = parseJsonPayload(text);
        const items = mapExtractedItems(parsed);
        if (!items.length) {
          return NextResponse.json({
            items: [],
            fileWarnings: [
              "ფაილიდან პოზიცია ვერ ამოვიღეთ. სცადეთ უფრო მკაფიო ფაილი ან CSV.",
            ],
          });
        }

        const reviewCount = items.filter((row) => row.needsReview).length;
        return NextResponse.json({
          items,
          fileWarnings: [
            `ამოღებულია ${items.length} პოზიცია${
              reviewCount ? ` · გადასამოწმებელი: ${reviewCount}` : ""
            }. ბაზაში ჯერ არაფერი ჩაიწერა.`,
          ],
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    return NextResponse.json({ error: lastError }, { status: 502 });
  } catch (error) {
    console.error("menu-import extract:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "იმპორტის ამოღება ვერ მოხერხდა.",
      },
      { status: 500 },
    );
  }
}
