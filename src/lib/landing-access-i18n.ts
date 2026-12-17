import type { LandingLocale } from "@/lib/landing-i18n";

export type LandingAccessCopy = {
  title: string;
  body: string;
  nameLabel: string;
  namePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  restaurantLabel: string;
  restaurantPlaceholder: string;
  noteLabel: string;
  noteOptional: string;
  notePlaceholder: string;
  submit: string;
  submitting: string;
  success: string;
  errorGeneric: string;
};

const en: LandingAccessCopy = {
  title: "Request access",
  body: "AltaTab is invitation-only for restaurants. Tell us about your venue and we'll follow up with membership details.",
  nameLabel: "Full name",
  namePlaceholder: "Alex Rivera",
  emailLabel: "Work email",
  emailPlaceholder: "you@restaurant.com",
  restaurantLabel: "Restaurant / group",
  restaurantPlaceholder: "Aurora Bistro",
  noteLabel: "Notes",
  noteOptional: "(optional)",
  notePlaceholder: "Locations, timeline, or questions…",
  submit: "Submit request",
  submitting: "Sending…",
  success: "Thanks — your request was sent. Our team will reach out shortly.",
  errorGeneric: "Could not send your request.",
};

const ka: LandingAccessCopy = {
  title: "წვდომის მოთხოვნა",
  body: "AltaTab ხელმისაწვდომია მხოლოდ მოწვევით რესტორნებისთვის. მოგვიყევით თქვენი ობიექტის შესახებ და ჩვენ დაგიკავშირდებით წევრობის დეტალებით.",
  nameLabel: "სახელი და გვარი",
  namePlaceholder: "მაგ.: გიორგი ბერიძე",
  emailLabel: "სამუშაო ელფოსტა",
  emailPlaceholder: "you@restaurant.com",
  restaurantLabel: "რესტორანი / ჯგუფი",
  restaurantPlaceholder: "მაგ.: Aurora Bistro",
  noteLabel: "შენიშვნები",
  noteOptional: "(არასავალდებულო)",
  notePlaceholder: "ლოკაციები, ვადები ან კითხვები…",
  submit: "მოთხოვნის გაგზავნა",
  submitting: "იგზავნება…",
  success: "გმადლობთ — მოთხოვნა გაიგზავნა. ჩვენი გუნდი მალევე დაგიკავშირდებათ.",
  errorGeneric: "მოთხოვნის გაგზავნა ვერ მოხერხდა.",
};

const ru: LandingAccessCopy = {
  title: "Запросить доступ",
  body: "AltaTab доступен ресторанам только по приглашению. Расскажите о своём заведении — мы свяжемся с деталями членства.",
  nameLabel: "Имя и фамилия",
  namePlaceholder: "напр.: Giorgi Beridze",
  emailLabel: "Рабочая эл. почта",
  emailPlaceholder: "you@restaurant.com",
  restaurantLabel: "Ресторан / группа",
  restaurantPlaceholder: "напр.: Aurora Bistro",
  noteLabel: "Заметки",
  noteOptional: "(необязательно)",
  notePlaceholder: "Локации, сроки или вопросы…",
  submit: "Отправить запрос",
  submitting: "Отправка…",
  success: "Спасибо — запрос отправлен. Команда скоро свяжется с вами.",
  errorGeneric: "Не удалось отправить запрос.",
};

export function landingAccessT(locale: LandingLocale): LandingAccessCopy {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  return en;
}
