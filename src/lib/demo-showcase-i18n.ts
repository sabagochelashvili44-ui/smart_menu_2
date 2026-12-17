import {
  DEFAULT_LANDING_LOCALE,
  isLandingLocale,
  type LandingLocale,
} from "@/lib/landing-i18n";

export type DemoShowcaseCopy = {
  eyebrow: string;
  title: string;
  lead: string;
  body: string;
  invite: string;
  continueLabel: string;
  contactLabel: string;
};

const en: DemoShowcaseCopy = {
  eyebrow: "AltaTab sample experience",
  title: "This is a preview demo — not the full product",
  lead:
    "This sample menu is designed to give you a clear sense of the guest journey: browsing dishes, opening the chef assistant, and seeing how table service looks and works in practice.",
  body:
    "What you see here is intentionally a visual showcase. Orders, kitchen operations, staff tools, and live restaurant data are limited or simulated so the interface stays simple and easy to understand. This page does not put a real restaurant live on AltaTab.",
  invite:
    "Looking for the complete platform — an AI host, sales-driving upsell offers, multilingual service, and an admin panel tailored to your restaurant? Get in touch and we’ll arrange a personal demo.",
  continueLabel: "Continue exploring",
  contactLabel: "Request full access",
};

const ka: DemoShowcaseCopy = {
  eyebrow: "AltaTab-ის ვიზუალური დემონსტრაცია",
  title: "ეს წინასწარი დემო ვერსიაა და არა სრული პროდუქტი!",
  lead:
    "ეს დემო მენიუ იმისთვისაა შექმნილი, რომ წარმოდგენა შეგექმნათ სტუმრის გზაზე: კერძების დათვალიერებაზე, შეფ-ასისტენტის გახსნასა და იმაზე, თუ როგორ გამოიყურება და მუშაობს მაგიდის სერვისი.",
  body:
    "რასაც აქ ხედავთ, განზრახ ვიზუალური თვალსაჩინოებაა. შეკვეთები, სამზარეულოს ოპერაციები, პერსონალის ხელსაწყოები და რესტორნის მიმდინარე მონაცემები შეზღუდული ან სიმულირებულია — რათა ინტერფეისი მარტივი და გასაგები იყოს. ეს გვერდი რეალურ რესტორანს AltaTab-ზე არ გადაიყვანს.",
  invite:
    "გსურთ სრული პლატფორმა — AI მასპინძელი, გაყიდვების გაზრდის შეთავაზებები (upsell), მრავალენოვანი სერვისი და თქვენს რესტორანზე მორგებული ადმინისტრაციული პანელი? დაგვიკავშირდით და პერსონალურ დემოს გაგიმართავთ.",
  continueLabel: "გააგრძელეთ დათვალიერება",
  contactLabel: "მოითხოვეთ სრული წვდომა",
};

const ru: DemoShowcaseCopy = {
  eyebrow: "Демо-опыт AltaTab",
  title: "Это предварительная демо-версия — а не полный продукт",
  lead:
    "Это демо-меню создано, чтобы вы получили ясное представление о пути гостя: просмотре блюд, работе шеф-ассистента и том, как выглядит и работает сервис за столом.",
  body:
    "То, что вы видите здесь, — намеренно визуальная демонстрация. Заказы, кухонные операции, инструменты персонала и текущие данные ресторана ограничены или смоделированы, чтобы интерфейс оставался простым и понятным. Эта страница не переводит реальный ресторан на AltaTab.",
  invite:
    "Хотите полную платформу — AI-хозяина, предложения для роста продаж (upsell), мультиязычный сервис и административную панель под ваш ресторан? Свяжитесь с нами — организуем персональную демонстрацию.",
  continueLabel: "Продолжить просмотр",
  contactLabel: "Запросить полный доступ",
};

const demoUi: Record<LandingLocale, DemoShowcaseCopy> = {
  en,
  ka,
  ru,
  uk: {
    eyebrow: "Демо-досвід AltaTab",
    title: "Це попередня демо-версія — а не повний продукт",
    lead:
      "Це демо-меню створене, щоб ви отримали чітке уявлення про шлях гостя: перегляд страв, роботу шеф-асистента та те, як виглядає й працює сервіс за столом.",
    body:
      "Те, що ви бачите тут, — навмисна візуальна демонстрація. Замовлення, кухонні операції, інструменти персоналу та поточні дані ресторану обмежені або змодельовані, щоб інтерфейс лишався простим і зрозумілим. Ця сторінка не переводить реальний заклад на AltaTab.",
    invite:
      "Бажаєте повну платформу — AI-господаря, пропозиції для зростання продажів (upsell), багатомовний сервіс і адміністративну панель під ваш ресторан? Зв’яжіться з нами — організуємо персональну демонстрацію.",
    continueLabel: "Продовжити перегляд",
    contactLabel: "Запросити повний доступ",
  },
  tr: {
    eyebrow: "AltaTab örnek deneyimi",
    title: "Bu bir önizleme demosu — tam ürün değil",
    lead:
      "Bu örnek menü, misafir yolculuğu hakkında net bir fikir vermek için hazırlandı: yemekleri gezinmek, şef asistanını açmak ve masa servisinin nasıl görünüp çalıştığını görmek.",
    body:
      "Burada gördüğünüz, bilinçli olarak görsel bir vitrindir. Siparişler, mutfak operasyonları, personel araçları ve restoranınızın anlık verileri sınırlı veya simüle edilmiştir — arayüzün sade ve anlaşılır kalması için. Bu sayfa gerçek bir restoranı AltaTab’e taşımaz.",
    invite:
      "Tam platformu mu istiyorsunuz — AI ev sahibi, satış artıran upsell önerileri, çok dilli hizmet ve restoranınıza özel yönetim paneli? Bize ulaşın; size özel bir demo düzenleyelim.",
    continueLabel: "Gezinmeye devam et",
    contactLabel: "Tam erişim iste",
  },
  de: {
    eyebrow: "AltaTab-Beispielerlebnis",
    title: "Das ist eine Vorab-Demo — nicht das vollständige Produkt",
    lead:
      "Dieses Beispielmenü soll Ihnen ein klares Bild der Gäste-Reise vermitteln: Gerichte entdecken, den Chef-Assistenten öffnen und sehen, wie der Service am Tisch aussieht und funktioniert.",
    body:
      "Was Sie hier sehen, ist bewusst eine visuelle Präsentation. Bestellungen, Küchenabläufe, Mitarbeiter-Tools und aktuelle Restaurantdaten sind eingeschränkt oder simuliert — damit die Oberfläche schlicht und verständlich bleibt. Diese Seite bringt kein echtes Restaurant auf AltaTab live.",
    invite:
      "Möchten Sie die komplette Plattform — AI-Host, umsatzstarke Upsell-Angebote, mehrsprachigen Service und ein Admin-Panel für Ihr Restaurant? Melden Sie sich — wir vereinbaren eine persönliche Demo.",
    continueLabel: "Weiter entdecken",
    contactLabel: "Vollen Zugang anfragen",
  },
  fr: {
    eyebrow: "Expérience démo AltaTab",
    title: "Ceci est une démo préalable — pas le produit complet",
    lead:
      "Ce menu démo a été conçu pour vous donner une vision claire du parcours client : parcourir les plats, ouvrir l’assistant chef, et voir comment le service à table s’affiche et fonctionne.",
    body:
      "Ce que vous voyez ici est volontairement une démonstration visuelle. Les commandes, les opérations de cuisine, les outils du personnel et les données live du restaurant sont limités ou simulés — pour garder l’interface simple et lisible. Cette page ne met pas un vrai restaurant en ligne sur AltaTab.",
    invite:
      "Vous souhaitez la plateforme complète — hôte IA, offres d’upsell pour stimuler les ventes, service multilingue et panneau d’administration adapté à votre restaurant ? Contactez-nous : nous organiserons une démo personnalisée.",
    continueLabel: "Continuer l’exploration",
    contactLabel: "Demander l’accès complet",
  },
  es: {
    eyebrow: "Experiencia de muestra AltaTab",
    title: "Esta es una versión demo previa — no el producto completo",
    lead:
      "Este menú de muestra está pensado para que os hagáis una idea clara del recorrido del comensal: explorar platos, abrir el asistente chef y ver cómo se presenta y funciona el servicio en mesa.",
    body:
      "Lo que veis aquí es, a propósito, una demostración visual. Los pedidos, las operaciones de cocina, las herramientas del personal y los datos en vivo del restaurante están limitados o simulados para que la interfaz sea sencilla y comprensible. Esta página no pone en marcha un restaurante real en AltaTab.",
    invite:
      "¿Queréis la plataforma completa — anfitrión de IA, ofertas de upsell para impulsar las ventas, servicio multilingüe y un panel de administración a medida de vuestro restaurante? Contactadnos y organizamos una demo personalizada.",
    continueLabel: "Seguir explorando",
    contactLabel: "Solicitar acceso completo",
  },
  it: {
    eyebrow: "Esperienza demo AltaTab",
    title: "Questa è una demo preliminare — non il prodotto completo",
    lead:
      "Questo menu demo è pensato per darvi un’idea chiara del percorso dell’ospite: sfogliare i piatti, aprire l’assistente chef e vedere come appare e funziona il servizio a tavola.",
    body:
      "Ciò che vedete qui è intenzionalmente una dimostrazione visiva. Ordini, operazioni di cucina, strumenti dello staff e dati in tempo reale del ristorante sono limitati o simulati, così l’interfaccia resta semplice e comprensibile. Questa pagina non porta un ristorante reale online su AltaTab.",
    invite:
      "Desiderate la piattaforma completa — host IA, proposte di upsell per far crescere le vendite, servizio multilingue e pannello amministrativo su misura per il vostro ristorante? Contattateci: organizzeremo una demo personale.",
    continueLabel: "Continua a esplorare",
    contactLabel: "Richiedi accesso completo",
  },
  pt: {
    eyebrow: "Experiência demo AltaTab",
    title: "Esta é uma versão demo prévia — não o produto completo",
    lead:
      "Este cardápio de amostra foi criado para dar uma noção clara da jornada do cliente: explorar pratos, abrir o assistente chef e ver como o serviço à mesa aparece e funciona.",
    body:
      "O que vê aqui é, de propósito, uma demonstração visual. Pedidos, operações de cozinha, ferramentas da equipa e dados em tempo real do restaurante estão limitados ou simulados — para a interface permanecer simples e clara. Esta página não coloca um restaurante real no ar com a AltaTab.",
    invite:
      "Pretende a plataforma completa — anfitrião de IA, ofertas de upsell para aumentar as vendas, serviço multilíngue e um painel administrativo feito à medida do seu restaurante? Fale connosco e agendamos uma demo personalizada.",
    continueLabel: "Continuar a explorar",
    contactLabel: "Pedir acesso completo",
  },
  pl: {
    eyebrow: "Próbne doświadczenie AltaTab",
    title: "To wstępna wersja demo — nie pełny produkt",
    lead:
      "To przykładowe menu powstało, byście mogli wyobrazić sobie ścieżkę gościa: przeglądanie dań, otwarcie asystenta szefa kuchni oraz to, jak wygląda i działa obsługa przy stole.",
    body:
      "To, co tu widzicie, jest celową wizualną prezentacją. Zamówienia, praca kuchni, narzędzia personelu i bieżące dane restauracji są ograniczone lub symulowane — aby interfejs był prosty i czytelny. Ta strona nie uruchamia prawdziwej restauracji na AltaTab.",
    invite:
      "Chcecie pełną platformę — gospodarza AI, oferty upsell zwiększające sprzedaż, wielojęzyczną obsługę i panel administracyjny dopasowany do Waszej restauracji? Skontaktujcie się z nami — zorganizujemy osobiste demo.",
    continueLabel: "Kontynuuj przeglądanie",
    contactLabel: "Poproś o pełny dostęp",
  },
  ar: {
    eyebrow: "تجربة AltaTab التجريبية",
    title: "هذه نسخة تجريبية أولية — وليست المنتج الكامل",
    lead:
      "أُعدّت هذه القائمة النموذجية لتمنحكم تصوّراً واضحاً لمسار الضيف: تصفّح الأطباق، وفتح مساعد الشيف، ورؤية كيف يبدو ويعمل خدمة الطاولة.",
    body:
      "ما ترونه هنا عرض بصري مقصود. الطلبات وعمليات المطبخ وأدوات الطاقم وبيانات المطعم اللحظية محدودة أو محاكاة — كي تبقى الواجهة بسيطة وسهلة الفهم. هذه الصفحة لا تنقل مطعماً حقيقياً إلى AltaTab.",
    invite:
      "هل ترغبون في المنصة الكاملة — مضيف ذكاء اصطناعي، وعروض upsell لزيادة المبيعات، وخدمة متعددة اللغات، ولوحة إدارة مخصّصة لمطعمكم؟ تواصلوا معنا وسنرتّب لكم عرضاً شخصياً.",
    continueLabel: "متابعة الاستكشاف",
    contactLabel: "اطلبوا الوصول الكامل",
  },
  zh: {
    eyebrow: "AltaTab 体验预览",
    title: "这是预览演示版——并非完整产品",
    lead:
      "这份示例菜单旨在帮您建立清晰的宾客旅程认知：浏览菜品、打开主厨助手，并了解餐桌服务如何呈现与运转。",
    body:
      "您在此看到的内容有意做成视觉展示。点单、厨房流程、员工工具以及餐厅实时数据均为受限或模拟状态，以便界面保持简洁易懂。本页面不会将真实餐厅正式上线到 AltaTab。",
    invite:
      "想要完整平台——AI 接待、促进销售的加购推荐、多语言服务，以及为您餐厅定制的管理后台？请与我们联系，我们将安排专属演示。",
    continueLabel: "继续浏览",
    contactLabel: "申请完整访问",
  },
  ja: {
    eyebrow: "AltaTab サンプル体験",
    title: "これは事前デモ版です — 完全な製品ではありません",
    lead:
      "このサンプルメニューは、ゲストの体験の流れをイメージしていただくために用意しています。料理を眺める、シェフアシスタントを開く、テーブルサービスの見た目と動きを確かめる——その一連をご覧ください。",
    body:
      "ここに表示されている内容は、意図的なビジュアルのショーケースです。注文、厨房オペレーション、スタッフ向けツール、店舗のリアルタイムデータは制限またはシミュレーションされており、画面をシンプルで分かりやすく保つためです。このページは実際の店舗を AltaTab で本番稼働させるものではありません。",
    invite:
      "AIホスト、売上を伸ばすアップセル提案、多言語対応、そして貴店に合わせた管理画面まで揃ったフルプラットフォームをご希望ですか？ご連絡ください。個別デモをご用意します。",
    continueLabel: "探索を続ける",
    contactLabel: "フルアクセスを申請",
  },
  ko: {
    eyebrow: "AltaTab 샘플 경험",
    title: "이것은 사전 데모 버전이며 — 완전한 제품이 아닙니다",
    lead:
      "이 샘플 메뉴는 손님 여정을 명확히 그려 볼 수 있도록 준비되었습니다. 메뉴를 살펴보고, 셰프 어시스턴트를 열고, 테이블 서비스가 어떻게 보이고 작동하는지 확인해 보세요.",
    body:
      "여기서 보시는 내용은 의도된 시각적 쇼케이스입니다. 주문, 주방 운영, 직원 도구, 레스토랑의 실시간 데이터는 제한되거나 시뮬레이션되어 있어 인터페이스가 단순하고 이해하기 쉽습니다. 이 페이지는 실제 레스토랑을 AltaTab에 정식 오픈하지 않습니다.",
    invite:
      "완전한 플랫폼이 필요하신가요 — AI 호스트, 매출을 높이는 업셀 제안, 다국어 서비스, 그리고 레스토랑에 맞춘 관리자 패널까지? 연락 주시면 맞춤 데모를 준비해 드립니다.",
    continueLabel: "계속 살펴보기",
    contactLabel: "전체 액세스 요청",
  },
  hi: {
    eyebrow: "AltaTab सैंपल अनुभव",
    title: "यह एक पूर्वावलोकन डेमो है — पूर्ण उत्पाद नहीं",
    lead:
      "यह सैंपल मेनू इसलिए बनाया गया है कि आपको मेहमान की यात्रा की स्पष्ट तस्वीर मिले: व्यंजन देखना, शेफ़ असिस्टेंट खोलना, और टेबल सेवा कैसे दिखती व काम करती है — यह समझना।",
    body:
      "यहाँ जो दिख रहा है, वह जानबूझकर एक दृश्य प्रदर्शन है। ऑर्डर, किचन संचालन, स्टाफ़ टूल और रेस्तरां के लाइव डेटा सीमित या सिम्युलेटेड हैं — ताकि इंटरफ़ेस सरल और सुस्पष्ट रहे। यह पेज किसी वास्तविक रेस्तरां को AltaTab पर लाइव नहीं करता।",
    invite:
      "क्या आप पूरा प्लेटफ़ॉर्म चाहते हैं — AI होस्ट, बिक्री बढ़ाने वाले अपसेल ऑफ़र, बहुभाषी सेवा, और आपके रेस्तरां के अनुरूप एडमिन पैनल? हमसे संपर्क करें; हम व्यक्तिगत डेमो आयोजित करेंगे।",
    continueLabel: "देखना जारी रखें",
    contactLabel: "पूर्ण एक्सेस अनुरोध करें",
  },
};

export function demoShowcaseT(locale: LandingLocale): DemoShowcaseCopy {
  return demoUi[locale] ?? en;
}

export function resolveDemoShowcaseLocale(
  raw: string | null | undefined,
): LandingLocale {
  const value = raw?.trim().toLowerCase() ?? "";
  if (isLandingLocale(value)) return value;
  return DEFAULT_LANDING_LOCALE;
}

/** Guest menu only supports ka/en/ru — map landing langs accordingly. */
export function landingLangToMenuLocale(
  raw: string | null | undefined,
): "ka" | "en" | "ru" | null {
  const value = raw?.trim().toLowerCase() ?? "";
  if (value === "ka" || value === "en" || value === "ru") return value;
  if (isLandingLocale(value)) return "en";
  return null;
}
