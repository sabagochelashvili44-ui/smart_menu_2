import type { LandingLocale } from "@/lib/landing-i18n";

export type FeatureItem = {
  title: string;
  body: string;
};

export type FeatureSection = {
  id: string;
  number: string;
  navLabel: string;
  title: string;
  intro: string;
  items: FeatureItem[];
};

export type LandingFeaturesCopy = {
  eyebrow: string;
  title: string;
  sub: string;
  sections: FeatureSection[];
  ctaTitle: string;
  ctaBody: string;
  ctaDemo: string;
  ctaContact: string;
  ctaHow: string;
};

const en: LandingFeaturesCopy = {
  eyebrow: "Features",
  title: "Why you need AltaTab",
  sub: "Every table, order, and guest visit affects both revenue and reputation. AltaTab unites the menu, chef assistant, table service, kitchen, inventory control, and analytics in one system — without slow paper processes and unnecessary confusion.",
  ctaTitle: "Ready to see AltaTab at work?",
  ctaBody:
    "Request a personal demo and we’ll see how the system fits your restaurant’s daily operations.",
  ctaDemo: "Open sample menu",
  ctaContact: "Request access",
  ctaHow: "How it works",
  sections: [
    {
      id: "digital-menu",
      number: "01",
      navLabel: "Digital menu",
      title: "A digital menu that sells on its own",
      intro:
        "Guests open the menu via QR code or link and see an always-updated, visually clear catalog on their phone — matched to your brand colors and logo.",
      items: [
        {
          title: "Instant updates",
          body: "If a dish runs out or changes, you no longer offer what isn’t there — without awkward refusals.",
        },
        {
          title: "Full information on one screen",
          body: "Photo, price in GEL, prep time, composition, allergens, and nutrition — guests decide faster and with more confidence.",
        },
        {
          title: "Opening-hours control",
          body: "The menu itself respects working hours and the venue’s status.",
        },
      ],
    },
    {
      id: "multilingual",
      number: "02",
      navLabel: "Languages",
      title: "Multilingual service for foreign guests",
      intro:
        "Tourists and foreign guests don’t need to wait for staff just to understand what’s in a dish.",
      items: [
        {
          title: "Georgian, English, and Russian",
          body: "Guests switch language with one tap, and missing translations can be translated on the spot when needed.",
        },
        {
          title: "More confidence in the choice",
          body: "Clear descriptions and composition speed up ordering and support a stronger average check.",
        },
      ],
    },
    {
      id: "ai-chef",
      number: "03",
      navLabel: "AI chef",
      title: "AI chef assistant — a personal advisor at every table",
      intro:
        "The built-in assistant helps guests choose exactly what they’ll enjoy and what suits them.",
      items: [
        {
          title: "Allergy and diet safety",
          body: "Gluten, dairy, nuts, or other limits — the assistant treats allergens as a hard constraint and offers safer picks.",
        },
        {
          title: "Smart pairings and add-ons",
          body: "A drink, side, or dessert appears at the moment a guest chooses a dish — based on pairings selected by the restaurant.",
        },
        {
          title: "Fast selection from chat",
          body: "In a few simple steps guests get ready recommendations and add dishes straight to the cart.",
        },
      ],
    },
    {
      id: "table-service",
      number: "04",
      navLabel: "Table service",
      title: "Shared table cart, simple service, and ratings",
      intro:
        "The whole table chooses dishes together, adds comments, and manages requests without confusion.",
      items: [
        {
          title: "Synced cart at the table",
          body: "Guests at one table see changes in a shared cart — especially convenient for groups and families.",
        },
        {
          title: "Call waiter and the bill",
          body: "Guests easily call a waiter, request the bill (card or cash), or ask to tidy the table — and see the request status.",
        },
        {
          title: "Ratings and Google Review",
          body: "Built-in guest rating can optionally open Google Review and help strengthen reputation and online visibility.",
        },
      ],
    },
    {
      id: "kitchen-floor",
      number: "05",
      navLabel: "Kitchen & floor",
      title: "Kitchen and floor — synced work with fewer mistakes",
      intro:
        "Less confusion between floor and kitchen means faster service and fewer ruined orders.",
      items: [
        {
          title: "Live board in real time",
          body: "Tickets sent by the waiter appear instantly on the board — with status control, editing, and a sound alert.",
        },
        {
          title: "Kitchen and bar separation",
          body: "Each station sees only its own work, which simplifies busy hours.",
        },
        {
          title: "Fast stock control",
          body: "Marking a dish unavailable reflects on the menu in the flow, while shift notes keep the team aligned.",
        },
      ],
    },
    {
      id: "back-office",
      number: "06",
      navLabel: "Back office",
      title: "Management behind the scenes — fast and simple",
      intro:
        "Owners and managers keep all core settings in one place.",
      items: [
        {
          title: "Menus, recipes, and QR codes",
          body: "Manage dishes, prices, categories, glass/bottle positions, and recipes; get translation help; print table QR codes in minutes.",
        },
        {
          title: "Full brand control",
          body: "Name, logo, colors, font, service fee, and assistant quick questions — all matched to your standard.",
        },
      ],
    },
    {
      id: "analytics-stock",
      number: "07",
      navLabel: "Analytics",
      title: "Inventory control and real analytics",
      intro:
        "Owners see real numbers, ingredient use, and guest behavior — without guesswork.",
      items: [
        {
          title: "Precise ingredient use",
          body: "See which ingredient was used and how much in a given period — simpler purchasing, less waste, clearer cost control.",
        },
        {
          title: "Revenue, check, and load",
          body: "Day and period metrics, peak hours, and wait time in one view.",
        },
        {
          title: "What people seek and what sells",
          body: "Top and rare dishes, guest menu behavior, and searches that find no result.",
        },
      ],
    },
    {
      id: "team-access",
      number: "08",
      navLabel: "Team & access",
      title: "Team and access security",
      intro:
        "Each employee gets exactly the access their role needs.",
      items: [
        {
          title: "Roles and invites",
          body: "Owner, manager, and waiter work within their permissions; team members are added by invite, email, and password — in Georgian, English, and Russian interfaces.",
        },
      ],
    },
  ],
};

const ka: LandingFeaturesCopy = {
  eyebrow: "ფუნქციები",
  title: "რატომ გჭირდება AltaTab",
  sub: "თითოეული მაგიდა, შეკვეთა და სტუმრის ვიზიტი გავლენას ახდენს როგორც შემოსავალზე, ისე რეპუტაციაზე. AltaTab აერთიანებს მენიუს, შეფ-ასისტენტს, მაგიდის სერვისს, სამზარეულოს, მარაგების კონტროლსა და ანალიტიკას ერთ სისტემაში — ნელი ქაღალდის პროცესებისა და ზედმეტი გაუგებრობების გარეშე.",
  ctaTitle: "მზად ხართ, ნახოთ AltaTab საქმეში?",
  ctaBody:
    "მოითხოვეთ პერსონალური დემო და ვნახოთ, როგორ მოერგება სისტემა თქვენი რესტორნის ყოველდღიურ მუშაობას.",
  ctaDemo: "სანიმუშო მენიუს გახსნა",
  ctaContact: "წვდომის მოთხოვნა",
  ctaHow: "როგორ მუშაობს",
  sections: [
    {
      id: "digital-menu",
      number: "01",
      navLabel: "ციფრული მენიუ",
      title: "ციფრული მენიუ, რომელიც თავად ყიდის",
      intro:
        "სტუმარი მენიუს QR კოდით ან ბმულით ხსნის და ტელეფონში ხედავს ყოველთვის განახლებულ, ვიზუალურად გამართულ კატალოგს — თქვენი ბრენდის ფერებსა და ლოგოზე მორგებულს.",
      items: [
        {
          title: "მყისიერი განახლება",
          body: "თუ კერძი ამოიწურა ან შეიცვალა, სტუმარს აღარ სთავაზობთ იმას, რაც აღარ არის — უხერხული უარების გარეშე.",
        },
        {
          title: "სრული ინფორმაცია ერთ ეკრანზე",
          body: "ფოტო, ფასი ლარში, მომზადების დრო, შემადგენლობა, ალერგენები და კვებითი ღირებულება — სტუმარი გადაწყვეტილებას სწრაფად და თავდაჯერებულად იღებს.",
        },
        {
          title: "სამუშაო საათების კონტროლი",
          body: "მენიუ თავად ითვალისწინებს სამუშაო საათებსა და ობიექტის სტატუსს.",
        },
      ],
    },
    {
      id: "multilingual",
      number: "02",
      navLabel: "ენები",
      title: "მრავალენოვანი სერვისი უცხოელი სტუმრებისთვის",
      intro:
        "ტურისტსა და უცხოელ სტუმარს არ სჭირდება მიმტანის ლოდინი მხოლოდ იმისთვის, რომ გაიგოს, რა დევს კერძში.",
      items: [
        {
          title: "ქართული, ინგლისური და რუსული",
          body: "სტუმარი ენას ერთი შეხებით ცვლის, ხოლო შეუვსებელი თარგმანები საჭიროების შემთხვევაში ავტომატურად ითარგმნება ადგილზე.",
        },
        {
          title: "მეტი თავდაჯერებულობა არჩევანში",
          body: "გასაგები აღწერა და შემადგენლობა ზრდის შეკვეთის სიჩქარეს და საშუალო ჩეკს.",
        },
      ],
    },
    {
      id: "ai-chef",
      number: "03",
      navLabel: "AI შეფი",
      title: "AI შეფ-ასისტენტი — პერსონალური მრჩეველი თითოეულ მაგიდასთან",
      intro:
        "ჩაშენებული ასისტენტი სტუმარს ეხმარება ზუსტად იმის არჩევაში, რაც მოეწონება და მოუხდება.",
      items: [
        {
          title: "ალერგიისა და დიეტის უსაფრთხოება",
          body: "გლუტენი, რძის პროდუქტები, თხილი თუ სხვა შეზღუდვები — ასისტენტი ალერგენებს მკაცრ შეზღუდვად ამუშავებს და სტუმარს უსაფრთხო არჩევანს სთავაზობს.",
        },
        {
          title: "ჭკვიანი შეხამება და დამატებები",
          body: "სასმელი, გარნირი ან დესერტი ჩნდება ზუსტად იმ მომენტში, როცა სტუმარი კერძს არჩევს — რესტორნის მიერ შერჩეული შეხამებების მიხედვით.",
        },
        {
          title: "სწრაფი შერჩევა ჩატიდან",
          body: "რამდენიმე მარტივი ნაბიჯით სტუმარი იღებს მზა რეკომენდაციებს და კერძებს პირდაპირ კალათაში ამატებს.",
        },
      ],
    },
    {
      id: "table-service",
      number: "04",
      navLabel: "მაგიდის სერვისი",
      title: "საერთო მაგიდის კალათა, მარტივი მომსახურება და შეფასება",
      intro:
        "მთელი მაგიდა ერთიანად არჩევს კერძებს, ამატებს კომენტარებს და მართავს მოთხოვნებს დაბნეულობის გარეშე.",
      items: [
        {
          title: "სინქრონული კალათა მაგიდაზე",
          body: "ერთი მაგიდის სტუმრები ერთ საერთო კალათაში ხედავენ ცვლილებებს, რაც განსაკუთრებით მოსახერხებელია კომპანიებისა და ოჯახებისთვის.",
        },
        {
          title: "მიმტანის გამოძახება და ანგარიში",
          body: "სტუმარი მარტივად იძახებს მიმტანს, ითხოვს ანგარიშს (ბარათით ან ნაღდით) ან მაგიდის მოწესრიგებას და ხედავს მოთხოვნის სტატუსს.",
        },
        {
          title: "შეფასების სისტემა და Google Review",
          body: "სისტემაში ჩაშენებულია სტუმრის შეფასების მექანიზმი, რომელიც სურვილისამებრ გადადის Google Review-ზე და ეხმარება რესტორანს რეპუტაციისა და ონლაინ ხილვადობის გაძლიერებაში.",
        },
      ],
    },
    {
      id: "kitchen-floor",
      number: "05",
      navLabel: "სამზარეულო",
      title: "სამზარეულო და დარბაზი — სინქრონული მუშაობა შეცდომების გარეშე",
      intro:
        "ნაკლები გაუგებრობა დარბაზსა და სამზარეულოს შორის ნიშნავს უფრო სწრაფ სერვისს და ნაკლებ გაფუჭებულ შეკვეთას.",
      items: [
        {
          title: "ცოცხალი დაფა რეალურ დროში",
          body: "მიმტანის მიერ გაგზავნილი ბილეთები მყისიერად ჩნდება დაფაზე — სტატუსების მართვით, რედაქტირებითა და ხმოვანი სიგნალით.",
        },
        {
          title: "სამზარეულოსა და ბარის გამიჯვნა",
          body: "თითოეული სადგური ხედავს მხოლოდ თავის სამუშაოს, რაც ამარტივებს დატვირთული საათების მართვას.",
        },
        {
          title: "მარაგის სწრაფი მართვა",
          body: "კერძის მიუწვდომლობის მონიშვნა პირდაპირ პროცესში აისახება მენიუზე, ხოლო ცვლის ჩანაწერები გუნდს ერთ ხაზზე ამყოფებს.",
        },
      ],
    },
    {
      id: "back-office",
      number: "06",
      navLabel: "კულისები",
      title: "მართვა კულისებიდან — სწრაფად და მარტივად",
      intro:
        "რესტორნის მფლობელსა და მენეჯერს ყველა ძირითადი პარამეტრი ერთ სივრცეში აქვს.",
      items: [
        {
          title: "მენიუს, რეცეპტებისა და QR კოდების მართვა",
          body: "კერძების, ფასების, კატეგორიების, ჭიქა/ბოთლის პოზიციებისა და რეცეპტების მართვა, თარგმანების დახმარება და მაგიდების QR კოდების ბეჭდვა რამდენიმე წუთში.",
        },
        {
          title: "ბრენდის სრული კონტროლი",
          body: "სახელი, ლოგო, ფერები, შრიფტი, მომსახურების საკომისიო და ასისტენტის სწრაფი კითხვები — ყველაფერი თქვენს სტანდარტზე მორგებული.",
        },
      ],
    },
    {
      id: "analytics-stock",
      number: "07",
      navLabel: "ანალიტიკა",
      title: "მარაგების კონტროლი და რეალური ანალიტიკა",
      intro:
        "მფლობელი ხედავს რეალურ ციფრებს, ინგრედიენტების ხარჯვასა და სტუმრის ქცევას — ვარაუდებისა და ბრმა გათვლების გარეშე.",
      items: [
        {
          title: "ზუსტი ინგრედიენტების ხარჯვა",
          body: "მფლობელს მარტივად შეუძლია ნახოს, რომელი ინგრედიენტი რამდენი დაიხარჯა კონკრეტულ პერიოდში — რაც ამარტივებს შესყიდვებს, ამცირებს დანაკარგს და აკონტროლებს თვითღირებულებას.",
        },
        {
          title: "შემოსავალი, ჩეკი და დატვირთვა",
          body: "დღისა და პერიოდის მაჩვენებლები, პიკური საათები და ლოდინის დრო ერთ ხედში.",
        },
        {
          title: "რას ეძებენ და რა იყიდება",
          body: "ტოპ და იშვიათი კერძები, სტუმრის ქცევა მენიუში და ძიებები, რომლებიც შედეგს ვერ პოულობს.",
        },
      ],
    },
    {
      id: "team-access",
      number: "08",
      navLabel: "გუნდი",
      title: "გუნდი და წვდომის უსაფრთხოება",
      intro:
        "თითოეულ თანამშრომელს აქვს ზუსტად ის წვდომა, რაც თავისი როლისთვის სჭირდება.",
      items: [
        {
          title: "როლები და მოწვევები",
          body: "მფლობელი, მენეჯერი და მიმტანი მუშაობენ საკუთარი უფლებამოსილების ფარგლებში; გუნდის წევრების დამატება ხდება მოწვევით, ელფოსტითა და პაროლით, ქართულ, ინგლისურ და რუსულ ინტერფეისში.",
        },
      ],
    },
  ],
};

const ru: LandingFeaturesCopy = {
  eyebrow: "Возможности",
  title: "Почему вам нужен AltaTab",
  sub: "Каждый стол, заказ и визит гостя влияют и на выручку, и на репутацию. AltaTab объединяет меню, шеф-ассистента, сервис за столом, кухню, контроль запасов и аналитику в одной системе — без медленных бумажных процессов и лишней путаницы.",
  ctaTitle: "Готовы увидеть AltaTab в деле?",
  ctaBody:
    "Запросите персональное демо — и посмотрим, как система впишется в ежедневную работу вашего ресторана.",
  ctaDemo: "Открыть демо-меню",
  ctaContact: "Запросить доступ",
  ctaHow: "Как это работает",
  sections: [
    {
      id: "digital-menu",
      number: "01",
      navLabel: "Цифровое меню",
      title: "Цифровое меню, которое само продаёт",
      intro:
        "Гость открывает меню по QR-коду или ссылке и видит на телефоне всегда актуальной, визуально аккуратный каталог — под цвета и логотип вашего бренда.",
      items: [
        {
          title: "Мгновенное обновление",
          body: "Если блюдо закончилось или изменилось, вы больше не предлагаете то, чего нет — без неловких отказов.",
        },
        {
          title: "Полная информация на одном экране",
          body: "Фото, цена в лари, время готовки, состав, аллергены и пищевая ценность — гость решает быстрее и увереннее.",
        },
        {
          title: "Контроль рабочих часов",
          body: "Меню само учитывает часы работы и статус заведения.",
        },
      ],
    },
    {
      id: "multilingual",
      number: "02",
      navLabel: "Языки",
      title: "Многоязычный сервис для иностранных гостей",
      intro:
        "Туристу и иностранному гостю не нужно ждать официанта только чтобы понять, что в блюде.",
      items: [
        {
          title: "Грузинский, английский и русский",
          body: "Гость меняет язык одним касанием, а незаполненные переводы при необходимости автоматически переводятся на месте.",
        },
        {
          title: "Больше уверенности в выборе",
          body: "Понятное описание и состав ускоряют заказ и поддерживают средний чек.",
        },
      ],
    },
    {
      id: "ai-chef",
      number: "03",
      navLabel: "AI-шеф",
      title: "AI шеф-ассистент — личный советник за каждым столом",
      intro:
        "Встроенный ассистент помогает гостю выбрать именно то, что понравится и подойдёт.",
      items: [
        {
          title: "Безопасность аллергий и диеты",
          body: "Глютен, молочное, орехи или другие ограничения — ассистент обрабатывает аллергены как жёсткое ограничение и предлагает безопасный выбор.",
        },
        {
          title: "Умные сочетания и допы",
          body: "Напиток, гарнир или десерт появляется в момент выбора блюда — по сочетаниям, заданным рестораном.",
        },
        {
          title: "Быстрый выбор из чата",
          body: "За несколько простых шагов гость получает готовые рекомендации и добавляет блюда прямо в корзину.",
        },
      ],
    },
    {
      id: "table-service",
      number: "04",
      navLabel: "Сервис стола",
      title: "Общая корзина стола, простой сервис и оценка",
      intro:
        "Весь стол вместе выбирает блюда, добавляет комментарии и управляет запросами без путаницы.",
      items: [
        {
          title: "Синхронная корзина за столом",
          body: "Гости одного стола видят изменения в общей корзине — особенно удобно для компаний и семей.",
        },
        {
          title: "Вызов официанта и счёт",
          body: "Гость легко вызывает официанта, просит счёт (картой или наличными) или уборку стола и видит статус запроса.",
        },
        {
          title: "Оценки и Google Review",
          body: "Встроенный механизм оценки гостя при желании переходит на Google Review и помогает усилить репутацию и онлайн-видимость.",
        },
      ],
    },
    {
      id: "kitchen-floor",
      number: "05",
      navLabel: "Кухня",
      title: "Кухня и зал — синхронная работа без ошибок",
      intro:
        "Меньше путаницы между залом и кухней значит более быстрый сервис и меньше испорченных заказов.",
      items: [
        {
          title: "Живая доска в реальном времени",
          body: "Тикеты, отправленные официантом, мгновенно появляются на доске — со статусами, правкой и звуковым сигналом.",
        },
        {
          title: "Разделение кухни и бара",
          body: "Каждая станция видит только свою работу, что упрощает пиковые часы.",
        },
        {
          title: "Быстрое управление запасами",
          body: "Отметка недоступности блюда сразу отражается в меню, а сменные записи держат команду на одной линии.",
        },
      ],
    },
    {
      id: "back-office",
      number: "06",
      navLabel: "Бэк-офис",
      title: "Управление за кулисами — быстро и просто",
      intro:
        "У владельца и менеджера все основные параметры в одном пространстве.",
      items: [
        {
          title: "Меню, рецепты и QR-коды",
          body: "Управление блюдами, ценами, категориями, позициями бокал/бутылка и рецептами, помощь с переводами и печать QR столов за несколько минут.",
        },
        {
          title: "Полный контроль бренда",
          body: "Название, логотип, цвета, шрифт, сервисный сбор и быстрые вопросы ассистента — всё под ваш стандарт.",
        },
      ],
    },
    {
      id: "analytics-stock",
      number: "07",
      navLabel: "Аналитика",
      title: "Контроль запасов и реальная аналитика",
      intro:
        "Владелец видит реальные цифры, расход ингредиентов и поведение гостя — без догадок и слепых расчётов.",
      items: [
        {
          title: "Точный расход ингредиентов",
          body: "Легко увидеть, какой ингредиент и сколько ушёл за период — проще закупки, меньше потерь, контроль себестоимости.",
        },
        {
          title: "Выручка, чек и нагрузка",
          body: "Показатели дня и периода, пиковые часы и время ожидания в одном виде.",
        },
        {
          title: "Что ищут и что продаётся",
          body: "Топ и редкие блюда, поведение гостя в меню и поиски без результата.",
        },
      ],
    },
    {
      id: "team-access",
      number: "08",
      navLabel: "Команда",
      title: "Команда и безопасность доступа",
      intro:
        "У каждого сотрудника ровно тот доступ, который нужен его роли.",
      items: [
        {
          title: "Роли и приглашения",
          body: "Владелец, менеджер и официант работают в рамках своих прав; добавление в команду — по приглашению, email и паролю, в грузинском, английском и русском интерфейсах.",
        },
      ],
    },
  ],
};

export function landingFeaturesT(locale: LandingLocale): LandingFeaturesCopy {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  return en;
}
