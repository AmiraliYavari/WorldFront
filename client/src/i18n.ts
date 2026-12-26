import { createContext, useContext } from 'react';
import type { Msg, Nation } from '../../shared/types';
import { world } from './map';

export const LANGS = { fa: 'فارسی', en: 'English', ar: 'العربية', tr: 'Türkçe', ru: 'Русский' } as const;
export type Lang = keyof typeof LANGS;

// Every row is [fa, en, ar, tr, ru], so a missing translation is a type error.
const ORDER: Lang[] = ['fa', 'en', 'ar', 'tr', 'ru'];
type Row = [string, string, string, string, string];
const T = {
  tagline: ['استراتژی و نبرد جهانی', 'Global Strategy & Warfare', 'استراتيجية وحرب عالمية', 'Küresel Strateji ve Savaş', 'Глобальная стратегия и война'],
  play: ['شروع بازی', 'Play', 'العب', 'Oyna', 'Играть'],
  playSub: ['نبرد سریع با ۶ رقیب', 'Quick match, 6 rivals', 'مباراة سريعة مع ٦ خصوم', 'Hızlı maç, 6 rakip', 'Быстрый матч, 6 соперников'],
  resume: ['ادامه‌ی بازی', 'Resume game', 'متابعة اللعبة', 'Oyuna devam et', 'Продолжить'],
  custom: ['بازی سفارشی', 'Custom game', 'لعبة مخصصة', 'Özel oyun', 'Своя игра'],
  howTo: ['آموزش', 'How to play', 'طريقة اللعب', 'Nasıl oynanır', 'Как играть'],
  multiplayer: ['چندنفره', 'Multiplayer', 'متعدد اللاعبين', 'Çok oyunculu', 'Мультиплеер'],
  leaderboards: ['جدول برترین‌ها', 'Leaderboards', 'المتصدرون', 'Liderlik tablosu', 'Рейтинг'],
  statistics: ['آمار', 'Statistics', 'الإحصائيات', 'İstatistikler', 'Статистика'],
  profile: ['پروفایل', 'Profile', 'الملف الشخصي', 'Profil', 'Профиль'],
  soon: ['به‌زودی', 'Soon', 'قريباً', 'Yakında', 'Скоро'],
  language: ['زبان', 'Language', 'اللغة', 'Dil', 'Язык'],
  online: ['سرور متصل است', 'Server connected', 'الخادم متصل', 'Sunucuya bağlı', 'Сервер подключён'],
  connecting: ['در حال اتصال به سرور…', 'Connecting to server…', 'جارٍ الاتصال بالخادم…', 'Sunucuya bağlanılıyor…', 'Подключение к серверу…'],
  lost: ['اتصال قطع شد. تلاش دوباره…', 'Connection lost. Reconnecting…', 'انقطع الاتصال. إعادة المحاولة…', 'Bağlantı koptu. Yeniden bağlanılıyor…', 'Связь потеряна. Переподключение…'],
  nationName: ['نام کشور شما', 'Nation name', 'اسم دولتك', 'Ülke adı', 'Название нации'],
  commander: ['فرمانده', 'Commander', 'القائد', 'Komutan', 'Командир'],
  rivals: ['تعداد رقیبان', 'Rival nations', 'عدد الخصوم', 'Rakip sayısı', 'Соперники'],
  start: ['آغاز نبرد', 'Start game', 'ابدأ المعركة', 'Savaşı başlat', 'Начать'],
  back: ['بازگشت', 'Back', 'رجوع', 'Geri', 'Назад'],
  help1: ['سرزمین خود را انتخاب کنید. برای حمله، کشور خود و سپس همسایه را بزنید. نیروی حمله باید از قدرت دفاع هدف بیشتر باشد.', 'Pick a homeland. Select it, then click a neighbor to attack. An attack must be larger than the target’s defense.', 'اختر وطنك، ثم حدده وانقر دولة مجاورة للهجوم. يجب أن يفوق هجومك دفاع الهدف.', 'Ana vatanını seç. Saldırmak için onu, sonra bir komşuyu tıkla. Saldırı gücü hedefin savunmasını aşmalı.', 'Выберите родину. Выделите её и щёлкните соседа для атаки. Атака должна превышать защиту цели.'],
  help2: ['سرباز استخدام کنید، مزرعه و صنعت بسازید و مرزها را مستحکم کنید. کوه و جنگل به سود مدافع است و حمله‌ی دریایی ضعیف‌تر.', 'Recruit troops, build farms and industry, and fortify borders. Mountains and forests favor the defender; sea landings are weaker.', 'جنّد الجنود وابنِ المزارع والمصانع وحصّن الحدود. الجبال والغابات في صالح المدافع، والإنزال البحري أضعف.', 'Asker topla, çiftlik ve sanayi kur, sınırları güçlendir. Dağ ve orman savunana yarar; çıkarma daha zayıftır.', 'Нанимайте войска, стройте фермы и заводы, укрепляйте границы. Горы и леса помогают защите; морской десант слабее.'],
  help3: ['برای پیروزی ۵۵٪ خشکی‌های جهان را بگیرید.', 'Hold 55% of the world’s land to win.', 'للفوز سيطر على ٥٥٪ من يابسة العالم.', 'Kazanmak için dünya karalarının %55’ini al.', 'Для победы захватите 55% суши.'],
  menu: ['منو', 'Menu', 'القائمة', 'Menü', 'Меню'],
  gold: ['طلا', 'Gold', 'الذهب', 'Altın', 'Золото'],
  food: ['غذا', 'Food', 'الغذاء', 'Yiyecek', 'Еда'],
  supplies: ['تدارکات', 'Supplies', 'الإمدادات', 'İkmal', 'Припасы'],
  population: ['جمعیت', 'Population', 'السكان', 'Nüfus', 'Население'],
  industry: ['صنعت', 'Industry', 'الصناعة', 'Sanayi', 'Промышленность'],
  army: ['ارتش', 'Army', 'الجيش', 'Ordu', 'Армия'],
  pause: ['توقف', 'Pause', 'إيقاف', 'Duraklat', 'Пауза'],
  choose: ['سرزمین خود را انتخاب کنید', 'Choose your homeland', 'اختر وطنك', 'Ana vatanını seç', 'Выберите родину'],
  standings: ['رده‌بندی', 'Standings', 'الترتيب', 'Sıralama', 'Позиции'],
  neutral: ['بی‌طرف', 'Neutral', 'محايدة', 'Tarafsız', 'Нейтральная'],
  troops: ['نیرو', 'Troops', 'الجنود', 'Asker', 'Войска'],
  people: ['مردم', 'People', 'السكان', 'Halk', 'Жители'],
  fort: ['استحکامات', 'Fort', 'التحصين', 'Tahkimat', 'Укрепления'],
  defense: ['قدرت دفاع', 'Defense strength', 'قوة الدفاع', 'Savunma gücü', 'Сила защиты'],
  sendShare: ['درصد اعزام در هر دستور', 'Send per order (%)', 'نسبة الإرسال لكل أمر (%)', 'Emir başına gönderim (%)', 'Отправлять за приказ (%)'],
  recruit: ['استخدام', 'Recruit', 'تجنيد', 'Asker al', 'Нанять'],
  farm: ['مزرعه', 'Farms', 'المزارع', 'Çiftlik', 'Фермы'],
  factory: ['کارخانه', 'Factories', 'المصانع', 'Fabrika', 'Заводы'],
  fortify: ['سنگربندی', 'Fortify', 'تحصين', 'Güçlendir', 'Укрепить'],
  maximum: ['حداکثر', 'Maximum', 'الحد الأقصى', 'En üst', 'Максимум'],
  taxes: ['مالیات', 'Taxes', 'الضرائب', 'Vergi', 'Налоги'],
  low: ['کم: رشد سریع', 'Low: fast growth', 'منخفضة: نمو سريع', 'Düşük: hızlı büyüme', 'Низкие: быстрый рост'],
  normal: ['متعادل', 'Normal', 'عادية', 'Normal', 'Обычные'],
  high: ['زیاد: طلای بیشتر', 'High: more gold', 'مرتفعة: ذهب أكثر', 'Yüksek: daha çok altın', 'Высокие: больше золота'],
  political: ['سیاسی', 'Political', 'سياسية', 'Siyasi', 'Политическая'],
  military: ['نظامی', 'Military', 'عسكرية', 'Askerî', 'Военная'],
  terrain: ['ناهمواری', 'Terrain', 'التضاريس', 'Arazi', 'Рельеф'],
  plains: ['دشت', 'Plains', 'سهول', 'Ova', 'Равнины'],
  forest: ['جنگل', 'Forest', 'غابات', 'Orman', 'Лес'],
  desert: ['بیابان', 'Desert', 'صحراء', 'Çöl', 'Пустыня'],
  mountain: ['کوهستان', 'Mountain', 'جبال', 'Dağ', 'Горы'],
  zoomIn: ['بزرگ‌نمایی', 'Zoom in', 'تكبير', 'Yakınlaştır', 'Приблизить'],
  zoomOut: ['کوچک‌نمایی', 'Zoom out', 'تصغير', 'Uzaklaştır', 'Отдалить'],
  close: ['بستن', 'Close', 'إغلاق', 'Kapat', 'Закрыть'],
  victory: ['پیروزی', 'Victory', 'النصر', 'Zafer', 'Победа'],
  defeat: ['شکست', 'Defeat', 'الهزيمة', 'Yenilgi', 'Поражение'],
  dominates: ['{a} بر جهان مسلط شد.', '{a} dominates the world.', '{a} تسيطر على العالم.', '{a} dünyaya hükmediyor.', '{a} правит миром.'],
  toMenu: ['بازگشت به منو', 'Back to menu', 'العودة إلى القائمة', 'Menüye dön', 'В меню'],
  tooWeak: ['نیرو کافی نیست؛ قدرت دفاع {n} است', 'Not enough troops: defense is {n}', 'الجنود غير كافين: الدفاع {n}', 'Asker yetersiz: savunma {n}', 'Мало войск: защита {n}'],
  founded: ['{a} در {t} بنیان‌گذاری شد', '{a} founded in {t}', 'تأسست {a} في {t}', '{a}, {t} topraklarında kuruldu', '{a}: основание в стране {t}'],
  took: ['{a} {t} را از {b} گرفت', '{a} took {t} from {b}', '{a} انتزعت {t} من {b}', '{a}, {t} bölgesini {b} elinden aldı', '{a} отбирает {t} у {b}'],
  repelled: ['حمله‌ی شما به {t} دفع شد', 'Your attack on {t} was repelled', 'صُدّ هجومك على {t}', '{t} saldırın püskürtüldü', 'Ваша атака на {t} отбита'],
  held: ['{t} در برابر {a} حفظ شد', 'You held {t} against {a}', 'صمدت {t} أمام {a}', '{t}, {a} saldırısına dayandı', '{t}: атака {a} отбита'],
  fallen: ['{a} سقوط کرد', '{a} has fallen', 'سقطت {a}', '{a} yıkıldı', '{a}: нация пала'],
  started: ['بازی قبلاً شروع شده است', 'The game has already started', 'بدأت اللعبة بالفعل', 'Oyun zaten başladı', 'Игра уже началась'],
  unknownTerritory: ['سرزمین نامعتبر', 'Unknown territory', 'إقليم غير معروف', 'Bilinmeyen bölge', 'Неизвестная территория'],
  cannotAct: ['الان امکان این کار نیست', 'You cannot act right now', 'لا يمكنك التصرف الآن', 'Şu anda işlem yapamazsın', 'Сейчас это невозможно'],
  badTax: ['مالیات نامعتبر', 'Invalid tax rate', 'ضريبة غير صالحة', 'Geçersiz vergi', 'Неверный налог'],
  notYours: ['این سرزمین مال شما نیست', 'You do not control that territory', 'لا تسيطر على هذا الإقليم', 'Bu bölge senin değil', 'Это не ваша территория'],
  badUpgrade: ['ارتقای نامعتبر', 'Invalid upgrade', 'ترقية غير صالحة', 'Geçersiz geliştirme', 'Неверное улучшение'],
  maxLevel: ['به بالاترین سطح رسیده', 'Already at maximum level', 'بلغ المستوى الأقصى', 'Zaten en üst seviyede', 'Уже максимальный уровень'],
  needGold: ['{n} طلا لازم است', 'Need {n} gold', 'تحتاج {n} ذهباً', '{n} altın gerekli', 'Нужно золота: {n}'],
  badTroops: ['تعداد نیرو نامعتبر', 'Invalid troop count', 'عدد جنود غير صالح', 'Geçersiz asker sayısı', 'Неверное число войск'],
  noGold: ['طلا کافی نیست', 'Not enough gold', 'الذهب غير كافٍ', 'Yeterli altın yok', 'Не хватает золота'],
  noSupplies: ['تدارکات نظامی کافی نیست', 'Not enough military supplies', 'الإمدادات غير كافية', 'Yeterli ikmal yok', 'Не хватает припасов'],
  noPeople: ['جمعیت اینجا کافی نیست', 'Not enough population here', 'السكان هنا لا يكفون', 'Burada yeterli nüfus yok', 'Не хватает населения'],
  unknownCommand: ['دستور نامعتبر', 'Unknown command', 'أمر غير معروف', 'Bilinmeyen komut', 'Неизвестная команда'],
  outOfReach: ['هدف در دسترس نیست', 'Target is out of reach', 'الهدف بعيد المنال', 'Hedef menzil dışında', 'Цель недосягаема'],
  noTroops: ['نیرو کافی نیست', 'Not enough troops', 'الجنود غير كافين', 'Yeterli asker yok', 'Не хватает войск'],
  tooManyArmies: ['ارتش‌های زیادی در حرکت‌اند', 'Too many armies on the move', 'جيوش كثيرة في الطريق', 'Yolda çok fazla ordu var', 'Слишком много армий в пути'],
  paused: ['برای دستور دادن، بازی را ادامه دهید', 'Unpause to give orders', 'استأنف اللعبة لإصدار الأوامر', 'Emir vermek için devam et', 'Снимите паузу, чтобы отдавать приказы'],
  invalid: ['پیام نامعتبر', 'Invalid message', 'رسالة غير صالحة', 'Geçersiz mesaj', 'Неверное сообщение'],
  full: ['سرور پر است', 'Server is full', 'الخادم ممتلئ', 'Sunucu dolu', 'Сервер заполнен'],
  gone: ['این بازی دیگر در دسترس نیست', 'That game is no longer available', 'لم تعد هذه اللعبة متاحة', 'Bu oyun artık yok', 'Эта игра больше недоступна'],
  noGame: ['بازی فعالی وجود ندارد', 'No active game', 'لا توجد لعبة نشطة', 'Etkin oyun yok', 'Нет активной игры'],
} satisfies Record<string, Row>;

export type Key = keyof typeof T;

// Rival names, in the order the engine creates them (nation ids 1–11).
const BOTS: Row[] = [
  ['پیمان آهنین', 'Iron Pact', 'الحلف الحديدي', 'Demir Pakt', 'Железный пакт'],
  ['اتحادیه‌ی نصف‌النهار', 'Meridian League', 'رابطة ميريديان', 'Meridyen Birliği', 'Меридианная лига'],
  ['پیمان شمال', 'Northern Accord', 'الوفاق الشمالي', 'Kuzey Mutabakatı', 'Северное согласие'],
  ['اتحاد کبالت', 'Cobalt Union', 'اتحاد الكوبالت', 'Kobalt Birliği', 'Кобальтовый союз'],
  ['قلمرو خاکستر', 'Ashen Dominion', 'مملكة الرماد', 'Kül Hâkimiyeti', 'Пепельный доминион'],
  ['جمهوری مرجان', 'Coral Republic', 'جمهورية المرجان', 'Mercan Cumhuriyeti', 'Коралловая республика'],
  ['موج‌خانه', 'Tideholm', 'تايدهولم', 'Tideholm', 'Тайдхольм'],
  ['جبهه‌ی سبز', 'Verdant Front', 'الجبهة الخضراء', 'Yeşil Cephe', 'Зелёный фронт'],
  ['ائتلاف کهربا', 'Amber Coalition', 'ائتلاف الكهرمان', 'Kehribar Koalisyonu', 'Янтарная коалиция'],
  ['دولت ابسیدین', 'Obsidian State', 'دولة السبج', 'Obsidyen Devleti', 'Обсидиановое государство'],
  ['کنکورد نقره‌ای', 'Silver Concord', 'الوئام الفضي', 'Gümüş İttifakı', 'Серебряный конкорд'],
];

export function translator(lang: Lang) {
  const column = ORDER.indexOf(lang);
  const locale = lang === 'fa' ? 'fa-IR' : lang === 'ar' ? 'ar-EG' : lang;
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const regions = new Intl.DisplayNames([locale], { type: 'region' });
  const num = (v: number) => (v >= 10000 ? compact : whole).format(v);
  const place = (id: number) => {
    const c = world.territories[id]!;
    return lang !== 'en' && c.code ? regions.of(c.code)! : c.name;
  };
  const t = (key: Key) => T[key][column]!;
  const nation = (n: Nation) => (n.bot ? (BOTS[n.id - 1]?.[column] ?? n.name) : n.name);
  const msg = (m: Msg, nations: Nation[] = []) => {
    if (!(m.key in T)) return m.key;
    return t(m.key as Key).replace(/\{(\w)\}/g, (_, k: 'a' | 'b' | 't' | 'n') => {
      const v = m.args?.[k];
      if (v === undefined) return '';
      return k === 't' ? place(v) : k === 'n' ? num(v) : (nations[v] ? nation(nations[v]) : '');
    });
  };
  const rtl = lang === 'fa' || lang === 'ar';
  const font = rtl ? "'Vazirmatn', sans-serif" : "'Exo 2', 'Vazirmatn', sans-serif";
  return { lang, rtl, font, t, num, place, nation, msg };
}

export const I18n = createContext({ ...translator('fa'), setLang: (_: Lang) => {} });
export const useI18n = () => useContext(I18n);
