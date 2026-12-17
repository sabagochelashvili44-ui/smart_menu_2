import type { LandingLocale } from "@/lib/landing-i18n";

export type AboutPillar = {
  title: string;
  body: string;
};

export type LandingAboutCopy = {
  title: string;
  lead: string;
  belief: string;
  uniteEyebrow: string;
  uniteTitle: string;
  pillars: AboutPillar[];
  approachEyebrow: string;
  approachTitle: string;
  approachBody: string;
  ctaContact: string;
  ctaFeatures: string;
};

const en: LandingAboutCopy = {
  title: "Built for restaurant rhythm, where every detail matters",
  lead: "AltaTab was created so the daily work of restaurants, cafés, and bars becomes calmer, more precise, and more guest-focused — without outdated paper habits and confusion.",
  belief:
    "We believe a great gastronomic experience starts not only with the taste of a dish, but with how simply and comfortably a guest chooses a dish, how quickly they receive service, and how aligned the team works behind the scenes.",
  uniteEyebrow: "Platform",
  uniteTitle: "What we unite in one platform",
  pillars: [
    {
      title: "Guest comfort",
      body: "Fast opening via QR, a multilingual menu, help with allergens and pairings through the chef assistant, and simple communication at the table.",
    },
    {
      title: "Operational clarity",
      body: "Synced work for waiters, floor, kitchen, and bar on a live board — with instant availability updates.",
    },
    {
      title: "Informed decisions",
      body: "Real data on sales, guest behavior, and ingredient use — without guesswork, under full owner and manager control.",
    },
  ],
  approachEyebrow: "Approach",
  approachTitle: "Our approach",
  approachBody:
    "We don’t add extra complexity where simplicity is needed. Every feature is built to save time on busy shifts, reduce mistakes, and help a venue raise both service quality and guest trust.",
  ctaContact: "Request access",
  ctaFeatures: "See features",
};

const ka: LandingAboutCopy = {
  title: "შექმნილი სარესტორნო რიტმისთვის, სადაც თითოეული დეტალი მნიშვნელოვანია",
  lead: "AltaTab შეიქმნა იმისთვის, რომ რესტორნის, კაფისა და ბარის ყოველდღიური მუშაობა გახდეს უფრო მშვიდი, ზუსტი და სტუმარზე ორიენტირებული — ქაღალდის მოძველებული ჩვევებისა და გაუგებრობების გარეშე.",
  belief:
    "ჩვენ გვჯერა, რომ კარგი გასტრონომიული გამოცდილება იწყება არა მხოლოდ კერძის გემოთი, არამედ იმით, რამდენად მარტივად და კომფორტულად არჩევს სტუმარი კერძს, რამდენად სწრაფად იღებს სერვისს და რამდენად შეთანხმებულად მუშაობს გუნდი კულისებში.",
  uniteEyebrow: "პლატფორმა",
  uniteTitle: "რას ვაერთიანებთ ერთ პლატფორმაში",
  pillars: [
    {
      title: "სტუმრის კომფორტი",
      body: "სწრაფი გახსნა QR-ით, მრავალენოვანი მენიუ, ალერგენებისა და შეხამებების დახმარება შეფ-ასისტენტთან და მარტივი კომუნიკაცია მაგიდასთან.",
    },
    {
      title: "ოპერაციული სიცხადე",
      body: "მიმტანის, დარბაზის, სამზარეულოსა და ბარის სინქრონული მუშაობა ცოცხალ დაფაზე და ხელმისაწვდომობის მყისიერი განახლება.",
    },
    {
      title: "გააზრებული გადაწყვეტილებები",
      body: "რეალური მონაცემები გაყიდვებზე, სტუმრის ქცევასა და ინგრედიენტების ხარჯვაზე — ვარაუდების გარეშე, მფლობელისა და მენეჯერის სრული კონტროლით.",
    },
  ],
  approachEyebrow: "მიდგომა",
  approachTitle: "ჩვენი მიდგომა",
  approachBody:
    "ჩვენ არ ვამატებთ ზედმეტ სირთულეს იქ, სადაც სიმარტივეა საჭირო. თითოეული ფუნქცია შექმნილია იმისთვის, რომ დაზოგოს დრო დატვირთულ ცვლებში, შეამციროს შეცდომები და დაეხმაროს ობიექტს, გაზარდოს როგორც მომსახურების ხარისხი, ისე სტუმრების ნდობა.",
  ctaContact: "წვდომის მოთხოვნა",
  ctaFeatures: "ფუნქციების ნახვა",
};

const ru: LandingAboutCopy = {
  title: "Создано для ресторанного ритма, где важна каждая деталь",
  lead: "AltaTab создан для того, чтобы ежедневная работа ресторана, кафе и бара стала спокойнее, точнее и ориентированнее на гостя — без устаревших бумажных привычек и путаницы.",
  belief:
    "Мы верим, что хороший гастрономический опыт начинается не только со вкуса блюда, но и с того, насколько просто и комфортно гость выбирает блюдо, насколько быстро получает сервис и насколько согласованно работает команда за кулисами.",
  uniteEyebrow: "Платформа",
  uniteTitle: "Что мы объединяем в одной платформе",
  pillars: [
    {
      title: "Комфорт гостя",
      body: "Быстрое открытие по QR, многоязычное меню, помощь с аллергенами и сочетаниями через шеф-ассистента и простая коммуникация за столом.",
    },
    {
      title: "Операционная ясность",
      body: "Синхронная работа официанта, зала, кухни и бара на живой доске и мгновенное обновление доступности.",
    },
    {
      title: "Осмысленные решения",
      body: "Реальные данные о продажах, поведении гостя и расходе ингредиентов — без догадок, при полном контроле владельца и менеджера.",
    },
  ],
  approachEyebrow: "Подход",
  approachTitle: "Наш подход",
  approachBody:
    "Мы не добавляем лишней сложности там, где нужна простота. Каждая функция создана, чтобы экономить время в загруженные смены, снижать ошибки и помогать заведению повышать и качество сервиса, и доверие гостей.",
  ctaContact: "Запросить доступ",
  ctaFeatures: "Смотреть возможности",
};

export function landingAboutT(locale: LandingLocale): LandingAboutCopy {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  return en;
}
