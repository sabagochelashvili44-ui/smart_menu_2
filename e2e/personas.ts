/**
 * Fixed guest scripts. Prices and dish names are filled from the live menu
 * when the suite starts. Optional AI guests stay off; nothing here calls a
 * model except the in-menu Chef Assistant through the normal UI.
 */
export const AI_GUESTS_ENABLED = false;

export const personas = {
  nino: {
    id: "georgian-regular",
    label: "Nino, Georgian-speaking regular, lunch",
    table: "E2E-A",
    steps: [
      "Open the Georgian House table menu on a narrow phone",
      "Search the live lunch dish by its Georgian name and add it",
      "Raise the quantity to 2",
      "Switch the menu to English, then Russian",
      "Check the dish title, cart, recommendations, quantity, and totals",
    ],
  },
  ivan: {
    id: "russian-budget",
    label: "Ivan, Russian-speaking guest with a budget",
    table: "E2E-RU",
    steps: [
      "Switch the menu to Russian",
      "Search the cheapest live main that has a Russian name",
      "Add one portion whose price fits the live budget",
      "Check the dish total and the service fee separately",
      "Call the waiter once and leave the ticket open",
    ],
  },
  emma: {
    id: "english-tourist",
    label: "Emma, English-speaking tourist, wine pairing",
    table: "E2E-B",
    steps: [
      "Switch the menu to English and open Chef Assistant",
      "Ask for one Georgian main and one drink within the live budget",
      "Ask which mains are below the live price threshold",
      "Ask about a dish whose allergens are empty",
    ],
  },
  tablePair: {
    id: "two-guests",
    label: "Nino and Emma at one table",
    table: "E2E-C",
    steps: [
      "Open the same dedicated table in two browsers",
      "Add a lunch dish and a drink at nearly the same time",
      "Set a note and a quantity on each line",
      "Call the waiter once, then refresh and call again",
    ],
  },
  kitchen: {
    id: "kitchen-service",
    label: "Kitchen and bar board",
    table: "E2E-D",
    steps: [
      "Add an available dish",
      "Mark that dish sold out from the kitchen screen",
      "Recheck the menu, Chef Assistant, open cart, and waiter call",
      "Restore the original availability",
    ],
  },
  manager: {
    id: "manager-review",
    label: "Manager review",
    table: "E2E-C",
    steps: [
      "Compare the known waiter call with today's dashboard and analytics",
      "Confirm open tickets are not sales",
      "Confirm the service fee is separate from dish sales",
      "Ask for an off-menu dish 4 times, then a 5th time",
    ],
  },
} as const;
