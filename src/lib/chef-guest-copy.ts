import type { MenuLocale } from "./menu-copy";

/** A foreign-language dish name in a question need not be the guest's language. */
export function chefGuestLocale(message: string, fallback: MenuLocale): MenuLocale {
  if (/[ა-ჰ]/u.test(message) && /რამდენ|არის|რომელ|რა\s|მაქვს|მინდა|ღვინო|ალერგ|თუ|მასთ/u.test(message)) return "ka";
  if (/[а-яё]/iu.test(message) && /сколько|како|каки|можно|аллерг|если|хочу|есть|что|мне/iu.test(message)) return "ru";
  if (/\b(what|which|how|does|with|please|can|allergic|recommend|is|tell)\b/i.test(message)) return "en";
  if (/[ა-ჰ]/u.test(message)) return "ka";
  if (/[а-яё]/iu.test(message)) return "ru";
  return /[a-z]{3}/i.test(message.replace(/\bGEL\b/gi, "")) ? "en" : fallback;
}

export const guestTurnCopy = {
  en: {
    cancel: "Cancel", retry: "Retry", cancelled: "Request cancelled.",
    timeout: "The chef took too long to reply. Please try again.",
    menu: "I couldn’t load the current menu. Please try again.",
    rate: (seconds: number) => `Too many requests. Try again in ${seconds} seconds.`,
    ready: "You can try again now.",
  },
  ru: {
    cancel: "Отменить", retry: "Повторить", cancelled: "Запрос отменён.",
    timeout: "Шеф не успел ответить. Пожалуйста, попробуйте ещё раз.",
    menu: "Не удалось загрузить актуальное меню. Пожалуйста, попробуйте ещё раз.",
    rate: (seconds: number) => `Слишком много запросов. Повторите через ${seconds} сек.`,
    ready: "Теперь можно попробовать ещё раз.",
  },
  ka: {
    cancel: "გაუქმება", retry: "ხელახლა ცდა", cancelled: "მოთხოვნა გაუქმებულია.",
    timeout: "შეფმა დროულად ვერ გიპასუხათ. გთხოვთ, სცადოთ ხელახლა.",
    menu: "მენიუს ჩატვირთვა ვერ მოხერხდა. გთხოვთ, სცადოთ ხელახლა.",
    rate: (seconds: number) => `ძალიან ბევრი მოთხოვნაა. სცადეთ ${seconds} წამში.`,
    ready: "ახლა შეგიძლიათ ხელახლა სცადოთ.",
  },
};

export function retryAfterMs(header: string | null) {
  const seconds = header && /^\d+$/.test(header) ? Number(header) : NaN;
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header ?? "") - Date.now();
  return Number.isFinite(ms) ? Math.min(Math.max(0, ms), 2_147_483_647) : 60_000;
}
