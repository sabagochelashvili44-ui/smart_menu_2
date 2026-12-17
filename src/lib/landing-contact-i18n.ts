import type { LandingLocale } from "@/lib/landing-i18n";

export type LandingContactCopy = {
  title: string;
  body: string;
  emailLabel: string;
  email: string;
  formTitle: string;
  nameLabel: string;
  namePlaceholder: string;
  venueLabel: string;
  venuePlaceholder: string;
  contactLabel: string;
  contactPlaceholder: string;
  messageLabel: string;
  messagePlaceholder: string;
  submit: string;
  submitting: string;
  success: string;
  errorGeneric: string;
};

const CONTACT_EMAIL = "menu@altatab.com";

const en: LandingContactCopy = {
  title: "Get in touch",
  body: "Have another question, want to book a personal demo, or curious how AltaTab fits your venue? Write to us and our team will get back to you shortly.",
  emailLabel: "Email",
  email: CONTACT_EMAIL,
  formTitle: "Contact form",
  nameLabel: "Full name",
  namePlaceholder: "e.g. Giorgi Beridze",
  venueLabel: "Venue name",
  venuePlaceholder: "Restaurant, café, bar",
  contactLabel: "Email or phone number",
  contactPlaceholder: "you@venue.com or +995…",
  messageLabel: "Message",
  messagePlaceholder: "Demo, features, or any other question",
  submit: "Send",
  submitting: "Sending…",
  success: "Thanks — your message was sent. Our team will reach out shortly.",
  errorGeneric: "Could not send your message.",
};

const ka: LandingContactCopy = {
  title: "დაგვიკავშირდით",
  body: "გაქვთ სხვა შეკითხვა, გსურთ პერსონალური დემოს ჩანიშვნა ან გაინტერესებთ, როგორ მოერგება AltaTab თქვენს ობიექტს? მოგვწერეთ და ჩვენი გუნდი მალევე დაგიკავშირდებათ.",
  emailLabel: "ელფოსტა",
  email: CONTACT_EMAIL,
  formTitle: "საკონტაქტო ფორმა",
  nameLabel: "სახელი და გვარი",
  namePlaceholder: "მაგ.: გიორგი ბერიძე",
  venueLabel: "ობიექტის სახელი",
  venuePlaceholder: "რესტორანი, კაფე, ბარი",
  contactLabel: "ელფოსტა ან ტელეფონის ნომერი",
  contactPlaceholder: "you@venue.com ან +995…",
  messageLabel: "შეტყობინება",
  messagePlaceholder: "დემო, ფუნქციონალი ან სხვა ნებისმიერი კითხვა",
  submit: "გაგზავნა",
  submitting: "იგზავნება…",
  success: "გმადლობთ — შეტყობინება გაიგზავნა. ჩვენი გუნდი მალევე დაგიკავშირდებათ.",
  errorGeneric: "შეტყობინების გაგზავნა ვერ მოხერხდა.",
};

const ru: LandingContactCopy = {
  title: "Свяжитесь с нами",
  body: "Есть другой вопрос, хотите записаться на персональное демо или интересно, как AltaTab подойдёт вашему заведению? Напишите нам — команда скоро свяжется с вами.",
  emailLabel: "Эл. почта",
  email: CONTACT_EMAIL,
  formTitle: "Контактная форма",
  nameLabel: "Имя и фамилия",
  namePlaceholder: "напр.: Giorgi Beridze",
  venueLabel: "Название заведения",
  venuePlaceholder: "Ресторан, кафе, бар",
  contactLabel: "Эл. почта или телефон",
  contactPlaceholder: "you@venue.com или +995…",
  messageLabel: "Сообщение",
  messagePlaceholder: "Демо, функции или любой другой вопрос",
  submit: "Отправить",
  submitting: "Отправка…",
  success: "Спасибо — сообщение отправлено. Команда скоро свяжется с вами.",
  errorGeneric: "Не удалось отправить сообщение.",
};

export function landingContactT(locale: LandingLocale): LandingContactCopy {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  return en;
}
