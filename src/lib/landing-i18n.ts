export const LANDING_LOCALES = [
  { id: "ka", native: "ქართული", short: "KA" },
  { id: "en", native: "English", short: "EN" },
  { id: "ru", native: "Русский", short: "RU" },
  { id: "uk", native: "Українська", short: "UK" },
  { id: "tr", native: "Türkçe", short: "TR" },
  { id: "de", native: "Deutsch", short: "DE" },
  { id: "fr", native: "Français", short: "FR" },
  { id: "es", native: "Español", short: "ES" },
  { id: "it", native: "Italiano", short: "IT" },
  { id: "pt", native: "Português", short: "PT" },
  { id: "pl", native: "Polski", short: "PL" },
  { id: "ar", native: "العربية", short: "AR" },
  { id: "zh", native: "中文", short: "ZH" },
  { id: "ja", native: "日本語", short: "JA" },
  { id: "ko", native: "한국어", short: "KO" },
  { id: "hi", native: "हिन्दी", short: "HI" },
] as const;

export type LandingLocale = (typeof LANDING_LOCALES)[number]["id"];

export const DEFAULT_LANDING_LOCALE: LandingLocale = "en";
export const LANDING_LOCALE_STORAGE_KEY = "altatab-landing-locale";

export function isLandingLocale(value: string): value is LandingLocale {
  return LANDING_LOCALES.some((locale) => locale.id === value);
}

type LandingCopy = {
  navFeatures: string;
  navHow: string;
  navAbout: string;
  navContact: string;
  /** Compact labels for the desktop header row. */
  navFeaturesShort: string;
  navHowShort: string;
  navAboutShort: string;
  navContactShort: string;
  signIn: string;
  requestAccess: string;
  language: string;
  heroTitle: string;
  heroSub: string;
  sloganLine1: string;
  sloganLine2: string;
  ctaDemo: string;
  ctaAdmin: string;
  platformEyebrow: string;
  platformTitle: string;
  platformSub: string;
  featureAiTitle: string;
  featureAiBody: string;
  featureUpsellTitle: string;
  featureUpsellBody: string;
  featureLangTitle: string;
  featureLangBody: string;
  featureOpsTitle: string;
  featureOpsBody: string;
  howEyebrow: string;
  howTitle: string;
  step1Title: string;
  step1Body: string;
  step2Title: string;
  step2Body: string;
  step3Title: string;
  step3Body: string;
  tryDemo: string;
  openAdmin: string;
  securityEyebrow: string;
  securityTitle: string;
  securityBody: string;
  pricingEyebrow: string;
  pricingTitle: string;
  pricingBody: string;
  contactEyebrow: string;
  contactTitle: string;
  contactBody: string;
  exploreMenu: string;
  footerTag: string;
  footerCopy: string;
  footerCtaTitle: string;
  footerNavHeading: string;
  footerSolutionsHeading: string;
  footerContactHeading: string;
  footerSolutionRestaurants: string;
  footerSolutionWine: string;
  footerSolutionTourist: string;
  footerSolutionMenu: string;
  footerLocation: string;
  footerEmailLabel: string;
  footerQuickContact: string;
  footerTerms: string;
  footerPrivacy: string;
  footerBackToTop: string;
  footerSocialFacebook: string;
  footerSocialInstagram: string;
  footerSocialLinkedin: string;
  footerSocialYoutube: string;
};

const en: LandingCopy = {
  navFeatures: "Features",
  navHow: "How it works",
  navAbout: "About Us",
  navContact: "Contact",
  navFeaturesShort: "Features",
  navHowShort: "How it works",
  navAboutShort: "About Us",
  navContactShort: "Contact",
  signIn: "Sign In",
  requestAccess: "Request Access",
  language: "Language",
  heroTitle: "The new standard of gastronomic service.",
  sloganLine1: "A new standard",
  sloganLine2: "for your space",
  heroSub:
    "Take your restaurant to the highest level. Give guests a flawless interactive experience, simplify order management, and boost efficiency with a personal digital assistant.",
  ctaDemo: "Explore Sample Menu",
  ctaAdmin: "Request a demo",
  platformEyebrow: "Platform",
  platformTitle: "Built for the dining room — and the bottom line",
  platformSub:
    "Everything guests need at the table, with tools owners need behind the scenes.",
  featureAiTitle: "Personal AI Chef Assistant",
  featureAiBody:
    "Guests chat in their own words — dish picks, wine pairings, and allergy-safe suggestions without waiting for a server.",
  featureUpsellTitle: "Smart Upselling",
  featureUpsellBody:
    "Surface drinks, sauces, and desserts at the right moment so average check size climbs without pushy scripts.",
  featureLangTitle: "Multilingual Support",
  featureLangBody:
    "Tourists order confidently in Georgian, English, Russian, and more — one menu, every language at the table.",
  featureOpsTitle: "Waiter Paging & Analytics",
  featureOpsBody:
    "Instant staff alerts from the table, plus an admin dashboard for menu, tables, and service performance.",
  howEyebrow: "How it works",
  howTitle: "From QR scan to fulfilled request",
  step1Title: "Scan the QR at the table",
  step1Body: "Guests open your branded digital menu on their phone — no app install.",
  step2Title: "Order & chat with the AI chef",
  step2Body: "Browse, ask questions, and get pairing help in any language.",
  step3Title: "Kitchen & waiter stay in sync",
  step3Body: "Requests reach staff instantly so service stays fast and personal.",
  tryDemo: "Try the live demo",
  openAdmin: "Open admin login",
  securityEyebrow: "Security & Access",
  securityTitle: "Membership-gated by design",
  securityBody:
    "There is no public signup. Restaurant staff sign in with invited accounts; owners manage roles, and guest menus stay separate from admin access.",
  pricingEyebrow: "Pricing / Membership",
  pricingTitle: "Exclusive plans for serious operators",
  pricingBody:
    "Altatab is sold as a paid membership. Request access and we'll tailor onboarding, AI usage, and multi-location options to your group.",
  contactEyebrow: "Contact / Enterprise",
  contactTitle: "Talk to us about your venues",
  contactBody:
    "Multi-location groups and enterprise rollouts start with a short access request. Existing members sign in to the admin panel.",
  exploreMenu: "Explore sample menu",
  footerTag:
    "Digital QR menu and table experience platform for restaurants, cafés, and bars.",
  footerCopy: "All rights reserved.",
  footerCtaTitle: "Ready to renew service at the table?",
  footerNavHeading: "Platform",
  footerSolutionsHeading: "Solutions",
  footerContactHeading: "Contact",
  footerSolutionRestaurants: "Restaurants & cafés",
  footerSolutionWine: "Wine bars",
  footerSolutionTourist: "Tourist-facing spaces",
  footerSolutionMenu: "Menu management",
  footerLocation: "Georgia",
  footerEmailLabel: "Email",
  footerQuickContact: "Quick contact",
  footerTerms: "Terms & conditions",
  footerPrivacy: "Privacy policy",
  footerBackToTop: "Back to top",
  footerSocialFacebook: "Facebook",
  footerSocialInstagram: "Instagram",
  footerSocialLinkedin: "LinkedIn",
  footerSocialYoutube: "YouTube",
};

const ka: LandingCopy = {
  navFeatures: "ფუნქციები",
  navHow: "როგორ მუშაობს",
  navAbout: "ჩვენს შესახებ",
  navContact: "კონტაქტი",
  navFeaturesShort: "ფუნქციები",
  navHowShort: "როგორ მუშაობს",
  navAboutShort: "ჩვენს შესახებ",
  navContactShort: "კონტაქტი",
  signIn: "შესვლა",
  requestAccess: "წვდომის მოთხოვნა",
  language: "ენა",
  heroTitle: "გასტრონომიული სერვისის ახალი სტანდარტი.",
  sloganLine1: "ახალი სტანდარტი",
  sloganLine2: "შენი სივრცისთვის",
  heroSub:
    "აიყვანე შენი რესტორანი უმაღლეს საფეხურზე. შეუქმენი სტუმრებს უნაკლო ინტერაქტიული გამოცდილება, გაამარტივე შეკვეთების მართვა და გაზარდე ეფექტურობა პერსონალური ციფრული ასისტენტით.",
  ctaDemo: "სანიმუშო მენიუს ნახვა",
  ctaAdmin: "მოითხოვე დემო",
  platformEyebrow: "პლატფორმა",
  platformTitle: "დარბაზისთვის — და ბიზნესის შედეგისთვის",
  platformSub:
    "სტუმარს სჭირდება ყველაფერი მაგიდაზე; მფლობელს — ხელსაწყოები კულისებში.",
  featureAiTitle: "პერსონალური AI შეფი",
  featureAiBody:
    "სტუმრები საკუთარი სიტყვებით ეკითხებიან — კერძები, ღვინის შეხამება და ალერგიის გათვალისწინება მიმტანის ლოდინის გარეშე.",
  featureUpsellTitle: "ჭკვიანი აპსელინგი",
  featureUpsellBody:
    "სასმელები, სოუსები და დესერტები სწორ მომენტში — საშუალო ჩეკი იზრდება აგრესიული სკრიპტების გარეშე.",
  featureLangTitle: "მრავალენოვანი მხარდაჭერა",
  featureLangBody:
    "ტურისტები თავდაჯერებულად შეუკვეთავენ ქართულად, ინგლისურად, რუსულად და სხვა ენებზე — ერთი მენიუ, ყველა ენა.",
  featureOpsTitle: "მიმტანის გამოძახება და ანალიტიკა",
  featureOpsBody:
    "მყისიერი შეტყობინებები პერსონალს და ადმინ დაფა მენიუს, მაგიდებისა და სერვისისთვის.",
  howEyebrow: "როგორ მუშაობს",
  howTitle: "QR სკანირებიდან შესრულებამდე",
  step1Title: "დაასკანერეთ QR მაგიდაზე",
  step1Body: "სტუმრები ხსნიან თქვენს ბრენდირებულ ციფრულ მენიუს ტელეფონზე — აპის გარეშე.",
  step2Title: "შეკვეთა და ჩატი AI შეფთან",
  step2Body: "დაათვალიერეთ, იკითხეთ და მიიღეთ შეხამების რჩევა ნებისმიერ ენაზე.",
  step3Title: "სამზარეულო და მიმტანი სინქრონშია",
  step3Body: "მოთხოვნები მყისიერად მიდის პერსონალთან — სერვისი სწრაფი და პირადი რჩება.",
  tryDemo: "ცოცხალი დემო",
  openAdmin: "ადმინ შესვლა",
  securityEyebrow: "უსაფრთხოება და წვდომა",
  securityTitle: "წევრობაზე დაფუძნებული წვდომა",
  securityBody:
    "საჯარო რეგისტრაცია არ არის. პერსონალი შედის მოწვეული ანგარიშებით; მფლობელი მართავს როლებს, სტუმრის მენიუ ადმინისგან გამოყოფილია.",
  pricingEyebrow: "ფასები / წევრობა",
  pricingTitle: "ექსკლუზიური გეგმები ოპერატორებისთვის",
  pricingBody:
    "Altatab ფასიანი წევრობაა. მოითხოვეთ წვდომა და მოვარგებთ ონბორდინგს, AI გამოყენებას და მრავალლოკაციას.",
  contactEyebrow: "კონტაქტი / Enterprise",
  contactTitle: "გველაპარაკეთ თქვენს ობიექტებზე",
  contactBody:
    "მრავალლოკაცია და enterprise დანერგვა იწყება მოკლე წვდომის მოთხოვნით. არსებული წევრები შედიან ადმინ პანელში.",
  exploreMenu: "სანიმუშო მენიუ",
  footerTag:
    "ციფრული QR მენიუ და მაგიდის გამოცდილების პლატფორმა რესტორნებისთვის, კაფეებისა და ბარებისთვის.",
  footerCopy: "ყველა უფლება დაცულია.",
  footerCtaTitle: "მზად ხართ განაახლოთ სერვისი მაგიდასთან?",
  footerNavHeading: "პლატფორმა",
  footerSolutionsHeading: "გადაწყვეტილებები",
  footerContactHeading: "კონტაქტი",
  footerSolutionRestaurants: "რესტორნები და კაფეები",
  footerSolutionWine: "ღვინის ბარები",
  footerSolutionTourist: "ტურისტული სივრცეები",
  footerSolutionMenu: "მენიუს მართვა",
  footerLocation: "საქართველო",
  footerEmailLabel: "ელფოსტა",
  footerQuickContact: "სწრაფი კონტაქტი",
  footerTerms: "წესები და პირობები",
  footerPrivacy: "კონფიდენციალურობის პოლიტიკა",
  footerBackToTop: "ზემოთ დაბრუნება",
  footerSocialFacebook: "Facebook",
  footerSocialInstagram: "Instagram",
  footerSocialLinkedin: "LinkedIn",
  footerSocialYoutube: "YouTube",
};

const ru: LandingCopy = {
  ...en,
  navFeatures: "Возможности",
  navHow: "Как это работает",
  navAbout: "О нас",
  navContact: "Контакт",
  navFeaturesShort: "Возможности",
  navHowShort: "Как это работает",
  navAboutShort: "О нас",
  navContactShort: "Контакт",
  signIn: "Войти",
  requestAccess: "Запросить доступ",
  language: "Язык",
  heroTitle: "Новый стандарт гастрономического сервиса.",
  sloganLine1: "Новый стандарт",
  sloganLine2: "для вашего заведения",
  heroSub:
    "Поднимите ресторан на новый уровень. Дайте гостям безупречный интерактивный опыт, упростите управление заказами и повысьте эффективность с персональным цифровым ассистентом.",
  ctaDemo: "Смотреть демо-меню",
  ctaAdmin: "Запросить демо",
  platformEyebrow: "Платформа",
  platformTitle: "Для зала — и для выручки",
  platformSub: "Всё для гостя за столом и инструменты для владельца за кулисами.",
  featureAiTitle: "Персональный ИИ-шеф",
  featureAiBody:
    "Гости спрашивают своими словами — блюда, вина и учёт аллергий без ожидания официанта.",
  featureUpsellTitle: "Умный апселл",
  featureUpsellBody:
    "Напитки, соусы и десерты в нужный момент — средний чек растёт без навязчивых скриптов.",
  featureLangTitle: "Мультиязычность",
  featureLangBody:
    "Туристы уверенно заказывают на грузинском, английском, русском и других языках.",
  featureOpsTitle: "Вызов официанта и аналитика",
  featureOpsBody:
    "Мгновенные оповещения персоналу и админ-дашборд для меню, столов и сервиса.",
  howEyebrow: "Как это работает",
  howTitle: "От QR-скана до выполнения",
  step1Title: "Сканируйте QR за столом",
  step1Body: "Гости открывают ваше цифровое меню на телефоне — без приложения.",
  step2Title: "Заказ и чат с ИИ-шефом",
  step2Body: "Смотрите меню, задавайте вопросы и получайте пары на любом языке.",
  step3Title: "Кухня и зал синхронизированы",
  step3Body: "Запросы сразу доходят до персонала — сервис остаётся быстрым.",
  tryDemo: "Живое демо",
  openAdmin: "Вход в админку",
  securityEyebrow: "Безопасность и доступ",
  securityTitle: "Доступ только по членству",
  securityBody:
    "Публичной регистрации нет. Персонал входит по приглашению; владелец управляет ролями.",
  pricingEyebrow: "Цены / подписка",
  pricingTitle: "Эксклюзивные планы для операторов",
  pricingBody:
    "Altatab — платная подписка. Запросите доступ, и мы подберём онбординг и AI под вашу сеть.",
  contactEyebrow: "Контакт / Enterprise",
  contactTitle: "Расскажите о ваших заведениях",
  contactBody:
    "Мультилокации и enterprise начинаются с короткой заявки. Участники входят в админку.",
  exploreMenu: "Демо-меню",
  footerTag:
    "Цифровое QR-меню и платформа опыта за столом для ресторанов, кафе и баров.",
  footerCopy: "Все права защищены.",
  footerCtaTitle: "Готовы обновить сервис за столом?",
  footerNavHeading: "Платформа",
  footerSolutionsHeading: "Решения",
  footerContactHeading: "Контакт",
  footerSolutionRestaurants: "Рестораны и кафе",
  footerSolutionWine: "Винные бары",
  footerSolutionTourist: "Туристические пространства",
  footerSolutionMenu: "Управление меню",
  footerLocation: "Грузия",
  footerEmailLabel: "Email",
  footerQuickContact: "Быстрый контакт",
  footerTerms: "Условия использования",
  footerPrivacy: "Политика конфиденциальности",
  footerBackToTop: "Наверх",
  footerSocialFacebook: "Facebook",
  footerSocialInstagram: "Instagram",
  footerSocialLinkedin: "LinkedIn",
  footerSocialYoutube: "YouTube",
};

/** Non-core locales fall back to English with localized chrome labels. */
function withChrome(
  nativeLanguageLabel: string,
  overrides: Partial<LandingCopy> = {},
): LandingCopy {
  return {
    ...en,
    language: nativeLanguageLabel,
    ...overrides,
  };
}

const landingUi: Record<LandingLocale, LandingCopy> = {
  en,
  ka,
  ru,
  uk: withChrome("Мова", {
    signIn: "Увійти",
    requestAccess: "Запросити доступ",
    navFeatures: "Можливості",
    navHow: "Як це працює",
    navAbout: "Про нас",
    navContact: "Контакт",
    navFeaturesShort: "Можливості",
    navHowShort: "Як це працює",
    navAboutShort: "Про нас",
    navContactShort: "Контакт",
    heroTitle: "Цифрове QR-меню та AI-офіціант для сучасних ресторанів",
    ctaDemo: "Переглянути демо-меню",
    ctaAdmin: "Адмін-панель ресторану",
  }),
  tr: withChrome("Dil", {
    signIn: "Giriş yap",
    requestAccess: "Erişim iste",
    navFeatures: "Özellikler",
    navHow: "Nasıl çalışır",
    navAbout: "Hakkımızda",
    navContact: "İletişim",
    navFeaturesShort: "Özellikler",
    navHowShort: "Nasıl çalışır",
    navAboutShort: "Hakkımızda",
    navContactShort: "İletişim",
    heroTitle: "Modern restoranlar için dijital QR menü ve AI garson",
    ctaDemo: "Örnek menüyü aç",
    ctaAdmin: "Restoran yönetim paneli",
  }),
  de: withChrome("Sprache", {
    signIn: "Anmelden",
    requestAccess: "Zugang anfragen",
    navFeatures: "Funktionen",
    navHow: "So funktioniert's",
    navAbout: "Über uns",
    navContact: "Kontakt",
    navFeaturesShort: "Funktionen",
    navHowShort: "So funktioniert's",
    navAboutShort: "Über uns",
    navContactShort: "Kontakt",
    heroTitle: "Digitales QR-Menü & KI-Kellner für moderne Restaurants",
    ctaDemo: "Beispielmenü öffnen",
    ctaAdmin: "Restaurant-Admin",
  }),
  fr: withChrome("Langue", {
    signIn: "Connexion",
    requestAccess: "Demander l'accès",
    navFeatures: "Fonctionnalités",
    navHow: "Comment ça marche",
    navAbout: "À propos",
    navContact: "Contact",
    navFeaturesShort: "Fonctionnalités",
    navHowShort: "Comment ça marche",
    navAboutShort: "À propos",
    navContactShort: "Contact",
    heroTitle: "Menu QR digital et serveur IA pour restaurants modernes",
    ctaDemo: "Voir le menu démo",
    ctaAdmin: "Panneau admin restaurant",
  }),
  es: withChrome("Idioma", {
    signIn: "Iniciar sesión",
    requestAccess: "Solicitar acceso",
    navFeatures: "Funciones",
    navHow: "Cómo funciona",
    navAbout: "Sobre nosotros",
    navContact: "Contacto",
    navFeaturesShort: "Funciones",
    navHowShort: "Cómo funciona",
    navAboutShort: "Sobre nosotros",
    navContactShort: "Contacto",
    heroTitle: "Menú QR digital y camarero IA para restaurantes modernos",
    ctaDemo: "Ver menú de muestra",
    ctaAdmin: "Panel de administración",
  }),
  it: withChrome("Lingua", {
    signIn: "Accedi",
    requestAccess: "Richiedi accesso",
    navFeatures: "Funzionalità",
    navHow: "Come funziona",
    navAbout: "Chi siamo",
    navContact: "Contatto",
    navFeaturesShort: "Funzionalità",
    navHowShort: "Come funziona",
    navAboutShort: "Chi siamo",
    navContactShort: "Contatto",
    heroTitle: "Menu QR digitale e cameriere IA per ristoranti moderni",
    ctaDemo: "Apri menu demo",
    ctaAdmin: "Pannello admin ristorante",
  }),
  pt: withChrome("Idioma", {
    signIn: "Entrar",
    requestAccess: "Solicitar acesso",
    navFeatures: "Recursos",
    navHow: "Como funciona",
    navAbout: "Sobre nós",
    navContact: "Contato",
    navFeaturesShort: "Recursos",
    navHowShort: "Como funciona",
    navAboutShort: "Sobre nós",
    navContactShort: "Contato",
    heroTitle: "Cardápio QR digital e garçom de IA para restaurantes modernos",
    ctaDemo: "Ver cardápio demo",
    ctaAdmin: "Painel admin do restaurante",
  }),
  pl: withChrome("Język", {
    signIn: "Zaloguj się",
    requestAccess: "Poproś o dostęp",
    navFeatures: "Funkcje",
    navHow: "Jak działa",
    navAbout: "O nas",
    navContact: "Kontakt",
    navFeaturesShort: "Funkcje",
    navHowShort: "Jak działa",
    navAboutShort: "O nas",
    navContactShort: "Kontakt",
    heroTitle: "Cyfrowe menu QR i kelner AI dla nowoczesnych restauracji",
    ctaDemo: "Zobacz przykładowe menu",
    ctaAdmin: "Panel admina restauracji",
  }),
  ar: withChrome("اللغة", {
    signIn: "تسجيل الدخول",
    requestAccess: "طلب الوصول",
    navFeatures: "الميزات",
    navHow: "كيف يعمل",
    navAbout: "من نحن",
    navContact: "تواصل",
    navFeaturesShort: "الميزات",
    navHowShort: "كيف يعمل",
    navAboutShort: "من نحن",
    navContactShort: "تواصل",
    heroTitle: "قائمة QR رقمية ونادل ذكي للمطاعم الحديثة",
    ctaDemo: "استكشف قائمة تجريبية",
    ctaAdmin: "لوحة إدارة المطعم",
  }),
  zh: withChrome("语言", {
    signIn: "登录",
    requestAccess: "申请访问",
    navFeatures: "功能",
    navHow: "使用方法",
    navAbout: "关于我们",
    navContact: "联系",
    navFeaturesShort: "功能",
    navHowShort: "使用方法",
    navAboutShort: "关于我们",
    navContactShort: "联系",
    heroTitle: "现代餐厅的数字二维码菜单与 AI 服务员",
    ctaDemo: "查看示例菜单",
    ctaAdmin: "餐厅管理后台",
  }),
  ja: withChrome("言語", {
    signIn: "ログイン",
    requestAccess: "アクセスを申請",
    navFeatures: "機能",
    navHow: "使い方",
    navAbout: "会社概要",
    navContact: "お問い合わせ",
    navFeaturesShort: "機能",
    navHowShort: "使い方",
    navAboutShort: "会社概要",
    navContactShort: "お問い合わせ",
    heroTitle: "現代のレストラン向けデジタルQRメニューとAIウェイター",
    ctaDemo: "サンプルメニューを見る",
    ctaAdmin: "レストラン管理画面",
  }),
  ko: withChrome("언어", {
    signIn: "로그인",
    requestAccess: "액세스 요청",
    navFeatures: "기능",
    navHow: "이용 방법",
    navAbout: "소개",
    navContact: "문의",
    navFeaturesShort: "기능",
    navHowShort: "이용 방법",
    navAboutShort: "소개",
    navContactShort: "문의",
    heroTitle: "현대 레스토랑을 위한 디지털 QR 메뉴와 AI 웨이터",
    ctaDemo: "샘플 메뉴 보기",
    ctaAdmin: "레스토랑 관리자 패널",
  }),
  hi: withChrome("भाषा", {
    signIn: "साइन इन",
    requestAccess: "एक्सेस अनुरोध",
    navFeatures: "सुविधाएँ",
    navHow: "कैसे काम करता है",
    navAbout: "हमारे बारे में",
    navContact: "संपर्क",
    navFeaturesShort: "सुविधाएँ",
    navHowShort: "कैसे काम करता है",
    navAboutShort: "हमारे बारे में",
    navContactShort: "संपर्क",
    heroTitle: "आधुनिक रेस्तरां के लिए डिजिटल QR मेनू और AI वेटर",
    ctaDemo: "सैंपल मेनू देखें",
    ctaAdmin: "रेस्तरां एडमिन पैनल",
  }),
};

export function landingT(locale: LandingLocale) {
  return landingUi[locale] ?? en;
}

export function landingLocaleMeta(locale: LandingLocale) {
  return (
    LANDING_LOCALES.find((item) => item.id === locale) ?? LANDING_LOCALES[1]
  );
}
