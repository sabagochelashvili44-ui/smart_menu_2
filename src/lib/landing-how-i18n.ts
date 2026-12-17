import type { LandingLocale } from "@/lib/landing-i18n";

export type HowStep = {
  title: string;
  body: string;
};

export type HowTrack = {
  id: string;
  navLabel: string;
  title: string;
  steps: HowStep[];
};

export type LandingHowCopy = {
  title: string;
  sub: string;
  tracks: HowTrack[];
  ctaDemo: string;
  ctaContact: string;
  ctaFeatures: string;
};

const en: LandingHowCopy = {
  title: "How AltaTab works",
  sub: "Simple steps for guests at the table and for daily operations on the floor, in the kitchen, and in admin.",
  ctaDemo: "Open sample menu",
  ctaContact: "Request access",
  ctaFeatures: "See features",
  tracks: [
    {
      id: "guest",
      navLabel: "Guest",
      title: "How the guest uses it",
      steps: [
        {
          title: "Open with QR and choose a language",
          body: "Guests scan the table QR or open a link without an app, pick a language (Georgian, English, or Russian), and browse updated dishes, prices, allergens, and composition.",
        },
        {
          title: "Help from the AI chef and a shared cart",
          body: "When needed, guests use the chef assistant to filter allergens or pair dishes, add items to the shared table cart, and leave a comment.",
        },
        {
          title: "Request, status, and rating",
          body: "Guests send a request via Call Waiter, follow progress, ask for the bill, and after the bill leave a rating (optionally opening Google Review).",
        },
      ],
    },
    {
      id: "restaurant",
      navLabel: "Restaurant",
      title: "How the restaurant manages it",
      steps: [
        {
          title: "Set up menu, tables, and brand",
          body: "Owners or managers create categories and dishes in admin (photo, price, allergens, recipe, glass/bottle, pairings), tune brand theme and hours, add the team, and print QR codes for tables.",
        },
        {
          title: "Work on the floor and in the kitchen",
          body: "Waiters, kitchen, and bar work from a live board — receive tickets, change statuses, mark sold-out dishes in real time, and share shift notes.",
        },
        {
          title: "Control ingredient use and results",
          body: "Owners track revenue, peak load, guest menu behavior, and see which ingredient was used and how much — for planning and purchasing.",
        },
      ],
    },
  ],
};

const ka: LandingHowCopy = {
  title: "როგორ მუშაობს AltaTab",
  sub: "მარტივი ეტაპები მაგიდასთან მყოფი სტუმრისთვის და ყოველდღიური ოპერაციებისთვის დარბაზში, სამზარეულოსა და ადმინში.",
  ctaDemo: "სანიმუშო მენიუს გახსნა",
  ctaContact: "წვდომის მოთხოვნა",
  ctaFeatures: "ფუნქციების ნახვა",
  tracks: [
    {
      id: "guest",
      navLabel: "სტუმარი",
      title: "როგორ იყენებს სტუმარი",
      steps: [
        {
          title: "გახსნა QR-ით და ენის არჩევა",
          body: "სტუმარი სკანერებს მაგიდაზე არსებულ QR კოდს ან ხსნის ბმულს აპლიკაციის გარეშე, ირჩევს ენას (ქართული, ინგლისური ან რუსული) და ათვალიერებს განახლებულ კერძებს, ფასებს, ალერგენებსა და შემადგენლობას.",
        },
        {
          title: "დახმარება AI შეფთან და საერთო კალათა",
          body: "საჭიროების შემთხვევაში სტუმარი იყენებს შეფ-ასისტენტს ალერგენების გასაფილტრად ან კერძების შესახამებლად, ამატებს პოზიციებს საერთო მაგიდის კალათაში და უთითებს კომენტარს.",
        },
        {
          title: "მოთხოვნა, სტატუსი და შეფასება",
          body: "სტუმარი აგზავნის მოთხოვნას „მიმტანის გამოძახებით“, აკვირდება პროგრესს, ითხოვს ანგარიშს და ანგარიშის შემდეგ ტოვებს შეფასებას (სურვილის შემთხვევაში — Google Review-ზე გადასვლით).",
        },
      ],
    },
    {
      id: "restaurant",
      navLabel: "რესტორანი",
      title: "როგორ მართავს რესტორანი",
      steps: [
        {
          title: "მენიუს, მაგიდებისა და ბრენდის გამართვა",
          body: "მფლობელი ან მენეჯერი ადმინ პანელიდან ქმნის კატეგორიებსა და კერძებს (ფოტო, ფასი, ალერგენები, რეცეპტი, ჭიქა/ბოთლი, შეხამებები), არეგულირებს ბრენდის თემასა და საათებს, ამატებს გუნდს და ბეჭდავს QR კოდებს მაგიდებისთვის.",
        },
        {
          title: "მუშაობა დარბაზსა და სამზარეულოში",
          body: "მიმტანი, სამზარეულო და ბარი მუშაობენ ცოცხალ დაფაზე — იღებენ ბილეთებს, ცვლიან სტატუსებს, რეალურ დროში ნიშნავენ ამოწურულ კერძებს და უზიარებენ ერთმანეთს ცვლის ჩანაწერებს.",
        },
        {
          title: "მარაგების ხარჯვისა და შედეგების კონტროლი",
          body: "მფლობელი აკვირდება შემოსავალს, პიკურ დატვირთვას, სტუმრის ქცევას მენიუში და ითვლის, რომელი ინგრედიენტი რამდენი დაიხარჯა დაგეგმვისა და შესყიდვებისთვის.",
        },
      ],
    },
  ],
};

const ru: LandingHowCopy = {
  title: "Как работает AltaTab",
  sub: "Простые этапы для гостя за столом и для ежедневных операций в зале, на кухне и в админке.",
  ctaDemo: "Открыть демо-меню",
  ctaContact: "Запросить доступ",
  ctaFeatures: "Смотреть возможности",
  tracks: [
    {
      id: "guest",
      navLabel: "Гость",
      title: "Как пользуется гость",
      steps: [
        {
          title: "Открытие по QR и выбор языка",
          body: "Гость сканирует QR на столе или открывает ссылку без приложения, выбирает язык (грузинский, английский или русский) и смотрит актуальные блюда, цены, аллергены и состав.",
        },
        {
          title: "Помощь AI-шефа и общая корзина",
          body: "При необходимости гость использует шеф-ассистента для фильтра аллергенов или сочетаний, добавляет позиции в общую корзину стола и указывает комментарий.",
        },
        {
          title: "Запрос, статус и оценка",
          body: "Гость отправляет запрос через «вызов официанта», следит за прогрессом, просит счёт и после счёта оставляет оценку (при желании — с переходом на Google Review).",
        },
      ],
    },
    {
      id: "restaurant",
      navLabel: "Ресторан",
      title: "Как управляет ресторан",
      steps: [
        {
          title: "Настройка меню, столов и бренда",
          body: "Владелец или менеджер в админке создаёт категории и блюда (фото, цена, аллергены, рецепт, бокал/бутылка, сочетания), настраивает тему бренда и часы, добавляет команду и печатает QR для столов.",
        },
        {
          title: "Работа в зале и на кухне",
          body: "Официант, кухня и бар работают с живой доски — принимают тикеты, меняют статусы, в реальном времени отмечают sold-out и делятся сменными записями.",
        },
        {
          title: "Контроль расхода запасов и результатов",
          body: "Владелец смотрит выручку, пиковую нагрузку, поведение гостя в меню и считает, какой ингредиент и сколько ушёл — для планирования и закупок.",
        },
      ],
    },
  ],
};

export function landingHowT(locale: LandingLocale): LandingHowCopy {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  return en;
}
