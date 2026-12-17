import type { LandingLocale } from "@/lib/landing-i18n";

export type LandingHubCopy = {
  valueEyebrow: string;
  valueTitle: string;
  valueSub: string;
  valueLangTitle: string;
  valueLangFocus: string;
  valueCartTitle: string;
  valueCartFocus: string;
  valueAssistTitle: string;
  valueAssistFocus: string;
  valueAnalyticsTitle: string;
  valueAnalyticsFocus: string;
  valueResultLine: string;
  valueCtaDemo: string;
  valueCtaContact: string;

  roiEyebrow: string;
  roiTitle: string;
  roiSub: string;
  roiCovers: string;
  roiWaitMin: string;
  roiTables: string;
  roiHoursSaved: string;
  roiCheckLift: string;
  roiStaffHours: string;
  roiCtaHow: string;
  roiCtaContact: string;
  roiPerMonth: string;

  insightsEyebrow: string;
  insightsTitle: string;
  insight1Badge: string;
  insight1Title: string;
  insight1Body: string;
  insight1Cta: string;
  insight1Metric: string;
  insight2Badge: string;
  insight2Title: string;
  insight2Body: string;
  insight2Cta: string;
  insight2Metric: string;
  insight3Badge: string;
  insight3Title: string;
  insight3Body: string;
  insight3Cta: string;
  insight3Metric: string;

  metricsEyebrow: string;
  metricsTitle: string;
  metricsSub: string;
  metric1Label: string;
  metric1Detail: string;
  metric2Label: string;
  metric2Detail: string;
  metric3Label: string;
  metric3Detail: string;
  metric4Label: string;
  metric4Detail: string;
  metricsFeaturesCta: string;

  routesEyebrow: string;
  routesTitle: string;
  routeFeaturesHook: string;
  routeFeaturesCta: string;
  routeHowHook: string;
  routeHowCta: string;
  routeAboutHook: string;
  routeAboutCta: string;
  routeContactHook: string;
  routeContactCta: string;

  floatContactLabel: string;
  floatContactTitle: string;
  floatContactBody: string;
  floatContactGo: string;
  floatContactAccess: string;
};

const en: LandingHubCopy = {
  valueEyebrow: "Business value",
  valueTitle:
    "More than a menu. Logic that helps the guest and strengthens the business.",
  valueSub:
    "AltaTab unites a smooth table experience with precise operational control — from a guest’s fast choice to an owner’s clear decisions.",
  valueLangTitle: "Multilingual menu & translation",
  valueLangFocus:
    "Remove language barriers for foreign guests and speed up confident choices.",
  valueCartTitle: "Table cart & ordering",
  valueCartFocus:
    "Guests build precise orders themselves — less waiting, fewer mistakes.",
  valueAssistTitle: "Assistant & dish recommendations",
  valueAssistFocus:
    "Confident picks by taste, portion, or pairing — natural check growth without pressure.",
  valueAnalyticsTitle: "Real-time analytics & management",
  valueAnalyticsFocus:
    "See sales, popular items, and load — decide where demand is and where service stalls.",
  valueResultLine:
    "Fewer errors. Better management. More revenue.",
  valueCtaDemo: "Explore sample menu",
  valueCtaContact: "Get in touch",

  roiEyebrow: "Value snapshot",
  roiTitle: "Estimate what you leave on the table",
  roiSub:
    "Tune the dials to your dining room. Numbers update live — then dig into the process or talk with us.",
  roiCovers: "Covers per night",
  roiWaitMin: "Avg. guest wait (min)",
  roiTables: "Active tables",
  roiHoursSaved: "Staff hours recovered / mo",
  roiCheckLift: "Potential check lift",
  roiStaffHours: "Fewer floor interruptions / mo",
  roiCtaHow: "See how it works",
  roiCtaContact: "Talk to us",
  roiPerMonth: "per month",

  insightsEyebrow: "Market reality",
  insightsTitle: "Why opportunities vanish mid-service",
  insight1Badge: "Up to 40% drop-off",
  insight1Title: "Unclear details stall the choice",
  insight1Body:
    "When composition, portion, or character isn’t fully clear on the menu, guests won’t risk asking — and often settle for a simpler, less profitable pick.",
  insight1Cta: "See more",
  insight1Metric: "Clarity",
  insight2Badge: "+12–18% check",
  insight2Title: "Add-on opportunities vanish mid-service",
  insight2Body:
    "On a busy floor, staff can’t recommend in time at every table — drinks, sides, and dessert simply never get asked for.",
  insight2Cta: "See more",
  insight2Metric: "Add-ons",
  insight3Badge: "Multilingual service",
  insight3Title: "Language barriers limit the choice",
  insight3Body:
    "When guests can’t grasp dish details, heat, or ingredients, they pick familiar and minimal options — cutting average check and the experience.",
  insight3Cta: "See more",
  insight3Metric: "Languages",

  metricsEyebrow: "On the floor",
  metricsTitle: "Practical value",
  metricsSub: "How the system helps guests and staff",
  metric1Label: "Fewer questions, faster decisions",
  metric1Detail:
    "Detailed dish info is available right at the table, so guests no longer need to wait for staff just to learn what’s in a dish.",
  metric2Label: "Fewer repetitive questions",
  metric2Detail:
    "Staff spend less time repeating the same answers and more time hosting when service is already busy.",
  metric3Label: "Less hesitation when choosing",
  metric3Detail:
    "When details are clear, guests decide with more confidence instead of defaulting to the safest, smallest option.",
  metric4Label: "Real-time adaptability",
  metric4Detail:
    "The floor adjusts as service unfolds — sold-outs, changes, and table context stay current without slowing the room.",
  metricsFeaturesCta: "See full functionality",

  routesEyebrow: "Go deeper",
  routesTitle: "Pick your next step",
  routeFeaturesHook: "What the product can do on the floor and in the back office.",
  routeFeaturesCta: "See capabilities",
  routeHowHook: "From QR scan to fulfilled request — the guest journey in motion.",
  routeHowCta: "Explore the process",
  routeAboutHook: "Why we built membership-first dining tech — and who it’s for.",
  routeAboutCta: "Meet the mission",
  routeContactHook: "Ready to map Altatab to your venues? We’re listening.",
  routeContactCta: "Get in touch",

  floatContactLabel: "Quick contact",
  floatContactTitle: "Questions about your venues?",
  floatContactBody: "Jump to contact or request access — no long forms required to start.",
  floatContactGo: "Contact page",
  floatContactAccess: "Request access",
};

const ka: LandingHubCopy = {
  ...en,
  valueEyebrow: "ბიზნეს-ღირებულება",
  valueTitle:
    "მეტი, ვიდრე მენიუ. ლოგიკა, რომელიც სტუმარს ეხმარება და ბიზნესს აძლიერებს.",
  valueSub:
    "AltaTab აერთიანებს მოსახერხებელ მაგიდის გამოცდილებასა და ზუსტ ოპერაციულ კონტროლს, სტუმრის სწრაფი არჩევანიდან მფლობელის მკაფიო გადაწყვეტილებებამდე.",
  valueLangTitle: "მრავალენოვანი მენიუ და თარგმანი",
  valueLangFocus:
    "უცხოელი სტუმრებისთვის ბარიერის მოხსნა და არჩევანის სისწრაფე.",
  valueCartTitle: "მაგიდის კალათა და შეკვეთის შედგენა",
  valueCartFocus:
    "სტუმარი თავად აგროვებს ზუსტ შეკვეთას — ნაკლები ლოდინი, ნაკლები შეცდომა.",
  valueAssistTitle: "ასისტენტი და კერძების რეკომენდაციები",
  valueAssistFocus:
    "თავდაჯერებული არჩევანი გემოვნებით, პორციით ან შეთავსებით — ჩეკის ბუნებრივი ზრდა ზეწოლის გარეშე.",
  valueAnalyticsTitle: "რეალური დროის ანალიტიკა და მენეჯმენტი",
  valueAnalyticsFocus:
    "გაყიდვები, პოპულარული პოზიციები და დატვირთვა — სად არის მოთხოვნა და სად შეფერხება.",
  valueResultLine:
    "ნაკლები შეცდომა. უკეთესი მენეჯმენტი. მეტი შემოსავალი.",
  valueCtaDemo: "სანიმუშო მენიუს ნახვა",
  valueCtaContact: "დაგვიკავშირდი",

  roiEyebrow: "ღირებულების სურათი",
  roiTitle: "დაიანგარიშე, რას ტოვებ მაგიდაზე",
  roiSub:
    "მოარგე ციფრები შენს დარბაზს. შედეგი მყისიერად იცვლება — შემდეგ გაიგე პროცესი ან დაგვიკავშირდი.",
  roiCovers: "სტუმარი ღამეში",
  roiWaitMin: "საშ. ლოდინი (წთ)",
  roiTables: "აქტიური მაგიდები",
  roiHoursSaved: "დაბრუნებული საათები / თვე",
  roiCheckLift: "ჩეკის პოტენციური ზრდა",
  roiStaffHours: "ნაკლები შეფერხება / თვე",
  roiCtaHow: "როგორ მუშაობს",
  roiCtaContact: "დაგვიკავშირდი",
  roiPerMonth: "თვეში",

  insightsEyebrow: "ბაზრის რეალობა",
  insightsTitle: "რატომ იკარგება შესაძლებლობა სერვისის შუაში",
  insight1Badge: "40%-მდე დანაკარგი",
  insight1Title: "გაურკვეველი დეტალები არჩევანს აფერხებს",
  insight1Body:
    "როცა მენიუში შემადგენლობა, პორცია ან კერძის ხასიათი ბოლომდე ცხადი არ არის, სტუმარი კითხვების გარეშე ვერ რისკავს და ხშირად უფრო მარტივ, ნაკლებად მომგებიან არჩევანზე ჩერდება.",
  insight1Cta: "სრულად",
  insight1Metric: "სიცხადე",
  insight2Badge: "+12–18% ჩეკი",
  insight2Title: "დამატებითი შეთავაზების შანსები სერვისში იკარგება",
  insight2Body:
    "დატვირთულ დარბაზში პერსონალს ყველა მაგიდასთან დროული რეკომენდაციის რესურსი არ ჰყოფნის — სასმელის, გარნირის ან დესერტის პოტენციური შეკვეთები კი უბრალოდ აღარ დგება.",
  insight2Cta: "სრულად",
  insight2Metric: "დანამატი",
  insight3Badge: "მულტიენოვანი სერვისი",
  insight3Title: "ენობრივი ბარიერი არჩევანს ზღუდავს",
  insight3Body:
    "როცა სტუმარი კერძის დეტალებს, სიცხარეს ან შემადგენლობას ვერ იგებს, რისკის ნაცვლად ნაცნობ და მინიმალურ ვარიანტს ირჩევს — რაც საშუალო ჩეკსა და გამოცდილებას ამცირებს.",
  insight3Cta: "სრულად",
  insight3Metric: "ენები",

  metricsEyebrow: "დარბაზში",
  metricsTitle: "პრაქტიკული სარგებელი",
  metricsSub: "რაში ეხმარება სისტემა სტუმარსა და პერსონალს",
  metric1Label: "ნაკლები კითხვა, სწრაფი გადაწყვეტილება",
  metric1Detail:
    "დეტალური ინფორმაცია კერძზე მაგიდასთანვეა ხელმისაწვდომი, ამიტომ სტუმარს აღარ სჭირდება პერსონალის ლოდინი მხოლოდ იმისთვის, რომ გაიგოს, რა დევს კერძში.",
  metric2Label: "ნაკლები გამეორებული კითხვა",
  metric2Detail:
    "პერსონალი ნაკლებად იმეორებს ერთსა და იმავე პასუხებს და მეტ დროს უთმობს მასპინძლობას, როცა დარბაზი უკვე დატვირთულია.",
  metric3Label: "ნაკლები ყოყმანი არჩევისას",
  metric3Detail:
    "როცა დეტალები გასაგებია, სტუმარი უფრო თავდაჯერებულად წყვეტს — და არ რჩება მხოლოდ უსაფრთხო, მინიმალურ ვარიანტზე.",
  metric4Label: "ადაპტაცია რეალურ დროში",
  metric4Detail:
    "დარბაზი ერგება სერვისის მიმდინარეობას — sold-out, ცვლილებები და მაგიდის კონტექსტი რჩება აქტუალური ტემპის შეფერხების გარეშე.",
  metricsFeaturesCta: "სრული ფუნქციონალის ნახვა",

  routesEyebrow: "გაიღრმავე",
  routesTitle: "აირჩიე შემდეგი ნაბიჯი",
  routeFeaturesHook: "რას აკეთებს პროდუქტი დარბაზში და კულისებში.",
  routeFeaturesCta: "შესაძლებლობები",
  routeHowHook: "QR სკანიდან შესრულებამდე — სტუმრის გზა მოძრაობაში.",
  routeHowCta: "პროცესის ნახვა",
  routeAboutHook: "რატომ ავაშენეთ წევრობაზე დაფუძნებული ტექნოლოგია.",
  routeAboutCta: "მისია",
  routeContactHook: "მზად ხარ Altatab-ის შენს ობიექტებზე მორგებისთვის?",
  routeContactCta: "დაგვიკავშირდი",

  floatContactLabel: "სწრაფი კონტაქტი",
  floatContactTitle: "კითხვები ობიექტებზე?",
  floatContactBody: "გადადი კონტაქტზე ან მოითხოვე წვდომა — გრძელი ფორმების გარეშე.",
  floatContactGo: "კონტაქტი",
  floatContactAccess: "წვდომის მოთხოვნა",
};

const ru: LandingHubCopy = {
  ...en,
  valueEyebrow: "Бизнес-ценность",
  valueTitle:
    "Больше, чем меню. Логика, которая помогает гостю и усиливает бизнес.",
  valueSub:
    "AltaTab объединяет удобный опыт за столом и точный операционный контроль — от быстрого выбора гостя до ясных решений владельца.",
  valueLangTitle: "Многоязычное меню и перевод",
  valueLangFocus:
    "Снимает языковой барьер для иностранных гостей и ускоряет выбор.",
  valueCartTitle: "Корзина стола и сбор заказа",
  valueCartFocus:
    "Гость сам собирает точный заказ — меньше ожидания и ошибок.",
  valueAssistTitle: "Ассистент и рекомендации блюд",
  valueAssistFocus:
    "Уверенный выбор по вкусу, порции или сочетанию — рост чека без давления.",
  valueAnalyticsTitle: "Аналитика и управление в реальном времени",
  valueAnalyticsFocus:
    "Продажи, хиты и нагрузка — где спрос и где сбои сервиса.",
  valueResultLine:
    "Меньше ошибок. Лучше управление. Больше выручки.",
  valueCtaDemo: "Смотреть демо-меню",
  valueCtaContact: "Связаться",
  roiEyebrow: "Оценка ценности",
  roiTitle: "Посчитайте, что остаётся на столе",
  roiSub:
    "Настройте под ваш зал. Цифры обновляются сразу — затем изучите процесс или напишите нам.",
  roiCovers: "Гостей за вечер",
  roiWaitMin: "Ср. ожидание (мин)",
  roiTables: "Активные столы",
  roiHoursSaved: "Часы персонала / мес",
  roiCheckLift: "Потенциал роста чека",
  roiStaffHours: "Меньше прерываний / мес",
  roiCtaHow: "Как это работает",
  roiCtaContact: "Связаться",
  roiPerMonth: "в месяц",
  insightsEyebrow: "Рынок",
  insightsTitle: "Почему возможности теряются посреди сервиса",
  insight1Badge: "До −40%",
  insight1Title: "Неясные детали тормозят выбор",
  insight1Body:
    "Когда состав, порция или характер блюда в меню не до конца ясны, гость без вопросов не рискует и часто останавливается на более простом, менее выгодном варианте.",
  insight1Cta: "Подробнее",
  insight1Metric: "Ясность",
  insight2Badge: "+12–18% чек",
  insight2Title: "Шансы допродаж теряются в сервисе",
  insight2Body:
    "В загруженном зале персоналу не хватает ресурса на своевременные рекомендации за каждым столом — напитки, гарниры и десерты просто не предлагаются.",
  insight2Cta: "Подробнее",
  insight2Metric: "Допы",
  insight3Badge: "Мультиязычный сервис",
  insight3Title: "Языковой барьер ограничивает выбор",
  insight3Body:
    "Когда гость не понимает детали блюда, остроту или состав, вместо риска он выбирает знакомое и минимальное — это снижает средний чек и впечатление.",
  insight3Cta: "Подробнее",
  insight3Metric: "Языки",
  metricsEyebrow: "В зале",
  metricsTitle: "Практическая польза",
  metricsSub: "Чем система помогает гостю и персоналу",
  metric1Label: "Меньше вопросов, быстрее решение",
  metric1Detail:
    "Подробная информация о блюде доступна прямо за столом, поэтому гостю больше не нужно ждать персонал только чтобы узнать, что в блюде.",
  metric2Label: "Меньше повторяющихся вопросов",
  metric2Detail:
    "Персонал меньше повторяет одни и те же ответы и больше времени тратит на гостеприимство, когда зал уже загружен.",
  metric3Label: "Меньше сомнений при выборе",
  metric3Detail:
    "Когда детали понятны, гость решает увереннее — и не останавливается только на самом безопасном, минимальном варианте.",
  metric4Label: "Адаптация в реальном времени",
  metric4Detail:
    "Зал подстраивается по ходу сервиса — sold-out, изменения и контекст стола остаются актуальными без замедления работы.",
  metricsFeaturesCta: "Смотреть полный функционал",
  routesEyebrow: "Дальше",
  routesTitle: "Выберите следующий шаг",
  routeFeaturesHook: "Что продукт даёт залу и бэк-офису.",
  routeFeaturesCta: "Возможности",
  routeHowHook: "От QR до выполнения — путь гостя.",
  routeHowCta: "Смотреть процесс",
  routeAboutHook: "Почему мы строим membership-first dining tech.",
  routeAboutCta: "Миссия",
  routeContactHook: "Готовы подогнать Altatab под ваши площадки?",
  routeContactCta: "Связаться",
  floatContactLabel: "Быстрый контакт",
  floatContactTitle: "Вопросы по площадкам?",
  floatContactBody: "Перейдите в контакт или запросите доступ.",
  floatContactGo: "Контакт",
  floatContactAccess: "Запросить доступ",
};

const hubByLocale: Partial<Record<LandingLocale, LandingHubCopy>> = {
  en,
  ka,
  ru,
};

export function landingHubT(locale: LandingLocale): LandingHubCopy {
  return hubByLocale[locale] ?? en;
}
