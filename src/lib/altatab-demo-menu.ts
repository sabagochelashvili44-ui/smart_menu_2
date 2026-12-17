import { DEFAULT_BRAND } from "@/lib/restaurant-brand";

export const ALTATAB_DEMO_SLUG = "altatab-demo";

const DEMO_RESTAURANT_ID = "00000000-0000-4000-8000-00000000demo";
const DEMO_TABLE_1 = "00000000-0000-4000-8000-00000000tb01";
const CAT = {
  starters: "00000000-0000-4000-8000-00000000cat1",
  mains: "00000000-0000-4000-8000-00000000cat2",
  drinks: "00000000-0000-4000-8000-00000000cat3",
} as const;

/** Built-in marketing showcase when production DB has no altatab-demo row. */
export function buildAltatabDemoMenu(tableId?: string) {
  const restaurant = {
    id: DEMO_RESTAURANT_ID,
    name: "AltaTab Demo",
    slug: ALTATAB_DEMO_SLUG,
    logo: "/brand/logo.png",
    logo_url: "/brand/logo.png",
    primary_color: DEFAULT_BRAND.primary_color,
    secondary_color: DEFAULT_BRAND.secondary_color,
    bg_color: DEFAULT_BRAND.bg_color,
    font: DEFAULT_BRAND.font,
    subscription_status: "active",
    hours_enabled: false,
  };

  const wanted = String(tableId ?? "1").trim() || "1";
  const table = {
    id: DEMO_TABLE_1,
    restaurant_id: DEMO_RESTAURANT_ID,
    table_number: wanted === "2" ? "2" : "1",
  };

  const categories = [
    {
      id: CAT.starters,
      restaurant_id: DEMO_RESTAURANT_ID,
      name: "წინაკერძები",
      name_en: "Starters",
      name_ru: "Закуски",
      order_index: 0,
    },
    {
      id: CAT.mains,
      restaurant_id: DEMO_RESTAURANT_ID,
      name: "ძირითადი",
      name_en: "Mains",
      name_ru: "Основные",
      order_index: 1,
    },
    {
      id: CAT.drinks,
      restaurant_id: DEMO_RESTAURANT_ID,
      name: "სასმელები",
      name_en: "Drinks",
      name_ru: "Напитки",
      order_index: 2,
    },
  ];

  const dishes = [
    {
      id: "00000000-0000-4000-8000-00000000d001",
      category_id: CAT.starters,
      name: "ციტრუსის სალათი",
      description: "დემო სალათი — ფოთლები, ციტრუსი და მსუბუქი ვინეგრეტი.",
      name_en: "Citrus Demo Salad",
      description_en:
        "Leafy greens, citrus segments, and a light vinaigrette.",
      name_ru: "Цитрусовый демо-салат",
      description_ru: "Зелень, цитрус и лёгкий винегрет.",
      price: 9.5,
      image_url:
        "https://images.unsplash.com/photo-1512621776951-a57141f12e6d?auto=format&fit=crop&w=1200&q=80",
      allergens: [] as string[],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d002",
      category_id: CAT.starters,
      name: "სახლის სუპი",
      description: "თბილი დემო სუპი — სეზონური ბოსტნეული.",
      name_en: "House Sample Soup",
      description_en: "Warm seasonal vegetable broth.",
      name_ru: "Домашний демо-суп",
      description_ru: "Тёплый овощной бульон.",
      price: 8,
      image_url:
        "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80",
      allergens: [] as string[],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d003",
      category_id: CAT.mains,
      name: "შემწვარი ნიმუში",
      description: "დემო ძირითადი კერძი — შემწვარი პროტეინი და გარნირი.",
      name_en: "Roasted Sample Plate",
      description_en: "Roasted protein with seasonal sides.",
      name_ru: "Жареное демо-блюдо",
      description_ru: "Жареный белок с гарниром.",
      price: 22,
      image_url:
        "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&q=80",
      allergens: [] as string[],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d004",
      category_id: CAT.mains,
      name: "პასტა დემო",
      description: "კრემოვანი დემო პასტა.",
      name_en: "Creamy Demo Pasta",
      description_en: "Creamy pasta plate for demo.",
      name_ru: "Кремовая демо-паста",
      description_ru: "Кремовая паста.",
      price: 16.5,
      image_url:
        "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=1200&q=80",
      allergens: ["gluten", "dairy"],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d005",
      category_id: CAT.mains,
      name: "ბოსტნეულის თეფში",
      description: "გრილზე შემწვარი ბოსტნეული.",
      name_en: "Garden Grill Plate",
      description_en: "Grilled vegetables.",
      name_ru: "Овощная демо-тарелка",
      description_ru: "Овощи-гриль.",
      price: 14,
      image_url:
        "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80",
      allergens: [] as string[],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d006",
      category_id: CAT.drinks,
      name: "დემო წითელი",
      description: "შუშა დემო წითელი ღვინო.",
      name_en: "Demo Red Pour",
      description_en: "A glass of red wine sample.",
      name_ru: "Демо красное",
      description_ru: "Бокал красного вина.",
      price: 10,
      image_url:
        "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=1200&q=80",
      allergens: ["sulfites"],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d007",
      category_id: CAT.drinks,
      name: "ცქრიალა ლიმონათი",
      description: "გაზირებული დემო ლიმონათი.",
      name_en: "Sparkling Demo Lemonade",
      description_en: "Sparkling lemonade placeholder.",
      name_ru: "Газированный демо-лимонад",
      description_ru: "Газированный лимонад.",
      price: 4.5,
      image_url:
        "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=1200&q=80",
      allergens: [] as string[],
      is_available: true,
    },
    {
      id: "00000000-0000-4000-8000-00000000d008",
      category_id: CAT.drinks,
      name: "ესპრესო დემო",
      description: "მოკლე ესპრესო.",
      name_en: "Demo Espresso",
      description_en: "Short espresso shot.",
      name_ru: "Демо эспрессо",
      description_ru: "Короткий эспрессо.",
      price: 3.5,
      image_url:
        "https://images.unsplash.com/photo-1514432324607-a09d9b4a3a74?auto=format&fit=crop&w=1200&q=80",
      allergens: [] as string[],
      is_available: true,
    },
  ];

  return {
    restaurant,
    table: tableId ? table : null,
    categories,
    dishes,
    quickPrompts: null as null,
  };
}

export function isAltatabDemoSlug(slug: string) {
  return slug.trim().toLowerCase() === ALTATAB_DEMO_SLUG;
}
