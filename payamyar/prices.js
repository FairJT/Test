// قیمت‌ها، مثل «داشبورد مرغ و قطعات»: هر پیامِ گروه‌های انتخابی که قیمت دارد یک «اعلام» است.
// هر اعلام: محصول، قیمت (هزار تومان برای هر کیلو، همان‌طور که در آگهی نوشته شده)،
// موجودی (تن، اگر گفته شده) و محل بارگیری (اگر گفته شده).
// «بهترین» یعنی ارزان‌ترین پیشنهاد؛ برای هر روز جدا حساب می‌شود.

// فهرست محصول‌ها، به همان ترتیبِ برنامه
export const PRODUCTS = [
  'مرغ گرم', 'مرغ منجمد', 'اکبر جوجه', 'مرغ مادر', 'شنیسل سینه', 'سینه با استخوان',
  'ران', 'بال و کتف', 'فیله', 'سنگدان', 'جگر', 'دل', 'خرده و خمیر',
];

// کلمه‌ی کامل: جاوااسکریپت \b را برای حروف فارسی نمی‌فهمد.
const B = '(?:^|[\\s:،؛\\-–(/*•▪🔸🔹✅👈])', E = '(?=$|[\\s:،؛\\-–)/.\\d*])';
const W = (src) => new RegExp(B + '(?:' + src + ')' + E, 'u');

// ترتیب تشخیص: عبارت‌های دقیق‌تر اول (مثلاً «سینه بی استخوان» قبل از «سینه»، «دل و جگر» قبل از «دل»).
// متن قبلاً normalize شده: «ي/ك» یکسان و نیم‌فاصله به فاصله تبدیل شده است.
const MATCHERS = [
  ['اکبر جوجه', W('اکبر\\s*جوجه|جوجه\\s*اکبر')],
  ['مرغ مادر', W('مرغ\\s*مادر|مادر')],
  ['شنیسل سینه', W('شنیسل(?:\\s*سینه)?|سینه\\s*(?:بی|بدون)\\s*استخوان')],
  ['فیله', W('فیله(?:\\s*(?:مرغ|سینه))?|مینیون')],
  ['سینه با استخوان', W('سینه(?:\\s*(?:با|کامل)\\s*استخوان|\\s*کامل|\\s*مرغ)?')],
  ['ران', W('ران(?:\\s*(?:کامل|مرغ|با\\s*کمر|(?:بی|بدون)\\s*استخوان))?|مچ\\s*ران|ساق')],
  ['بال و کتف', W('بال(?:\\s*و\\s*کتف|\\s*کامل|\\s*ساده)?|کتف')],
  ['سنگدان', W('سنگدان')],
  ['جگر', W('دل\\s*و\\s*جگر|جگر')],
  ['دل', W('دل')],
  ['خرده و خمیر', W('خرده(?:\\s*و\\s*خمیر|\\s*مرغ)?|خمیر(?:\\s*مرغ)?|گوشت\\s*چرخ')],
  ['مرغ منجمد', W('مرغ\\s*منجمد')],   // «منجمد» تنها، عنوانِ بخش است
  ['مرغ گرم', W('مرغ(?:\\s*(?:گرم|تازه|کامل|بسته\\s*بندی|فله|درجه\\s*\\S+))?|لاشه')],
];

const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
export function normalize(s) {
  return String(s || '')
    .replace(/[۰-۹]/g, (d) => FA.indexOf(d))
    .replace(/[٠-٩]/g, (d) => AR.indexOf(d))
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه')
    .replace(/[\u200c\u200f\u200e\u0640]/g, ' ')        // نیم‌فاصله، علامت‌های جهت، کشیده
    .replace(/[\u064B-\u0652]/g, '')                     // اعراب
    .replace(/(\d)٫(\d)/g, '$1.$2')                      // ممیز فارسی
    .replace(/(\d)[٬,،'](?=\d{3}(?!\d))/g, '$1')          // جداکننده‌ی هزارگان
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')             // 125.000
    .replace(/[ \t]+/g, ' ')
    .trim();
}
const norm = (s) => normalize(s).toLowerCase();

const QTY_UNITS = /^(تن|کیلویی|کیلو|کیلوگرم|گرمی|گرم|عدد|کارتن|بسته|درصد|%|روز|روزه|ساعت|سال|ماه|دستگاه|ماشین)$/;

// عددهای یک خط با واحدشان
function tokens(line) {
  const clean = line
    .replace(/\d{2,4}\/\d{1,2}\/\d{1,2}/g, ' ')          // تاریخ ۱۴۰۵/۹/۲۸
    .replace(/\d{1,2}:\d{2}/g, ' ');                       // ساعت
  const out = [];
  const re = /(\d+(?:[./]\d+)?)\s*(هزار\s*تومان|هزارتومان|هزار|تومان|تومن|ت(?=\s|$)|ریال|تن(?=\s|$|[،,.])|کیلویی|کیلوگرم|کیلو|گرمی|گرم|عدد|کارتن|بسته|درصد|%|روزه|روز|ساعت|سال|ماه|دستگاه|ماشین)?/g;
  let m;
  while ((m = re.exec(clean))) {
    const raw = m[1];
    const unit = (m[2] || '').replace(/\s/g, '');
    const before = clean.slice(Math.max(0, m.index - 12), m.index);
    out.push({ raw, unit, before, value: parseFloat(raw.replace('/', '.')), index: m.index, end: m.index + m[0].length, clean });
  }
  return out;
}

const PRICE_MIN = 5, PRICE_MAX = 2000;   // هزار تومان برای هر کیلو

// قیمت یک خط به هزار تومان؛ آخرین عدد معتبر، و در بازه عدد کمتر
function priceIn(line) {
  const prices = [];
  for (const t of tokens(line)) {
    if (QTY_UNITS.test(t.unit)) continue;
    if (/^0\d{6,}/.test(t.raw) || t.raw.replace(/\D/g, '').length >= 8) continue;      // تلفن
    if (/(موجودی|ظرفیت|سایز|وزن|کد|شماره|تعداد|تولید|کشتار|بار)\s*[:：]?\s*$/.test(t.before)) continue;
    let k;
    if (t.unit === 'ریال') k = t.value / 10000;
    else if (t.unit.startsWith('هزار')) k = t.value;
    else k = t.value >= 1000 ? t.value / 1000 : t.value;   // «۱۴۵» یعنی ۱۴۵ هزار؛ «۱۴۵۰۰۰» یعنی همان
    if (k >= PRICE_MIN && k <= PRICE_MAX) prices.push({ k: Math.round(k * 10) / 10, ...t });
  }
  if (!prices.length) return null;
  const last = prices[prices.length - 1], prev = prices[prices.length - 2];
  // بازه: «۲۱۵ تا ۲۲۰» یا «215-220» → عدد کمتر
  if (prev && /^\s*(-|–|تا|الی|\/)\s*$/.test(last.clean.slice(prev.end, last.index))) return Math.min(prev.k, last.k);
  return last.k;
}

// موجودی به تن: «۲۰ تن»، «موجودی ۱۵»، «۵۰۰۰ کیلو»
function stockIn(line) {
  for (const t of tokens(line)) {
    if (t.unit === 'تن') return t.value;
    if (/^(کیلو|کیلوگرم)$/.test(t.unit) && t.value >= 100) return Math.round(t.value / 100) / 10;
    if (!t.unit && /(موجودی|ظرفیت|بار)\s*[:：]?\s*$/.test(t.before) && t.value > 0 && t.value <= 500) return t.value;
  }
  return null;
}

// محل بارگیری: «بارگیری تهران»، «محل بارگیری: قم»، «تحویل درب کشتارگاه بابل»
const LOC_RE = /(?:محل\s*بارگیری|بارگیری|بار\s*گیری|محل\s*تحویل|تحویل(?:\s*درب)?|ارسال\s*از|بار\s*از)\s*[:：\-]?\s*(?:از\s+|در\s+)?([^\n\d،,.:؛()*]{2,40})/;
function locationIn(text) {
  const m = text.match(LOC_RE);
  if (!m) return '';
  return m[1].split(/\s+(?=موجودی|قیمت|تماس|جهت|هر\s|نقد|تن(?:\s|$))/)[0].replace(/[\s\-–]+$/, '').trim();
}

const isFrozenCtx = (s) => /منجمد|یخ\s*زده|فریز/.test(s);
const isFreshCtx = (s) => /تازه|گرم/.test(s);

function productOf(line, frozen) {
  for (const [name, re] of MATCHERS) {
    if (re.test(line)) return name === 'مرغ گرم' && (frozen || isFrozenCtx(line)) ? 'مرغ منجمد' : name;
  }
  return null;
}

// متن یک پیام → اعلام‌ها: [{ product, price, stock, location, line }]
export function parseAnnouncements(text) {
  const all = normalize(text);
  const lines = all.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const msgLocation = locationIn(all);
  const found = [];
  let frozen = false;      // «منجمد» در عنوانِ بخشی از پیام
  let pending = null;      // محصولی که قیمتش در خط بعد آمده
  for (const line of lines) {
    const product = productOf(line, frozen);
    const price = priceIn(line);
    if (!product && price == null) {
      if (isFrozenCtx(line)) frozen = true; else if (isFreshCtx(line)) frozen = false;
      if (pending && stockIn(line) != null) pending.stock = stockIn(line);
      continue;
    }
    if (product && price != null) {
      found.push({ product, price, stock: stockIn(line), location: locationIn(line), line });
      pending = null;
    } else if (product) {
      pending = { product, stock: stockIn(line), location: locationIn(line), line };
    } else if (pending) {
      found.push({ ...pending, price, stock: pending.stock ?? stockIn(line), line: pending.line + ' ' + line });
      pending = null;
    }
  }
  // موجودیِ کل پیام فقط وقتی به محصول نسبت داده می‌شود که پیام یک محصول داشته باشد
  const msgStock = found.length === 1 ? (lines.map(stockIn).find((s) => s != null) ?? null) : null;
  for (const f of found) {
    if (f.stock == null) f.stock = msgStock;
    if (!f.location) f.location = msgLocation;
  }
  return found;
}

// کلید روز به وقت تهران، مثل 2026-12-19
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayKey = (ts) => dayFmt.format(new Date(ts));
const startOfDay = (ts) => Date.parse(dayKey(ts) + 'T00:00:00+03:30');

// همه‌ی اعلام‌های گروه‌های انتخابی در N روز اخیر (N=1 یعنی فقط امروز)، از جدید به قدیم
export function collectOffers({ store, groups, days = 30, now = Date.now() }) {
  const since = startOfDay(now) - (days - 1) * 86400000;
  const offers = [];
  for (const gk of groups) {
    const chat = store.chats[gk];
    if (!chat) continue;
    for (const m of store.messages[gk] || []) {
      if (m.ts < since || !m.text || m.out) continue;
      for (const a of parseAnnouncements(m.text)) {
        offers.push({
          ...a, ts: m.ts, day: dayKey(m.ts), msgId: m.id,
          platform: chat.platform, chat: chat.id, chatName: chat.name,
          seller: m.fromName || chat.name, sellerKey: `${gk}|${m.from || chat.id}`,
        });
      }
    }
  }
  return offers.sort((a, b) => b.ts - a.ts);
}

function applyFilters(offers, { product, minStock = 0, location = '', onlyStock = false }) {
  const loc = norm(location).trim();
  return offers.filter((o) =>
    (!product || o.product === product) &&
    (!onlyStock || o.stock != null) &&
    (!(minStock > 0) || (o.stock != null && o.stock >= minStock)) &&
    (!loc || norm(o.location).includes(loc)));
}

// بهترین قیمت‌ها: برای هر روز جدا، از ارزان به گران.
// «هر فروشنده یک بار»: از هر فروشنده در هر روز فقط آخرین اعلامش برای آن محصول.
export function bestByDay(offers, filters = {}) {
  const days = new Map();
  for (const o of applyFilters(offers, filters)) {
    if (!days.has(o.day)) days.set(o.day, []);
    days.get(o.day).push(o);
  }
  return [...days.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([day, items]) => {
      let rows = items;
      if (filters.oncePerSeller !== false) {
        const latest = new Map();
        for (const o of items) {           // items از جدید به قدیم است
          const k = o.sellerKey + '|' + o.product;
          if (!latest.has(k)) latest.set(k, o);
        }
        rows = [...latest.values()];
      }
      rows = [...rows].sort((a, b) => a.price - b.price || b.ts - a.ts);
      return { day, count: items.length, best: rows[0], offers: rows };
    });
}

// همه‌ی قیمت‌ها: همه‌ی اعلام‌ها، جدیدترین یا ارزان‌ترین اول
export function allPrices(offers, filters = {}, sort = 'new') {
  const list = applyFilters(offers, filters);
  return sort === 'price' ? [...list].sort((a, b) => a.price - b.price || b.ts - a.ts) : list;
}

// اعلام‌کننده‌ها: هر فروشنده با تعداد اعلام، آخرین زمان و آخرین قیمتِ هر محصول
export function sellers(offers) {
  const map = new Map();
  for (const o of offers) {                // از جدید به قدیم
    if (!map.has(o.sellerKey)) map.set(o.sellerKey, { seller: o.seller, chatName: o.chatName, platform: o.platform, chat: o.chat, count: 0, lastTs: o.ts, latest: {} });
    const s = map.get(o.sellerKey);
    s.count++;
    if (!s.latest[o.product]) s.latest[o.product] = { price: o.price, ts: o.ts, stock: o.stock, location: o.location };
  }
  return [...map.values()]
    .map((s) => ({ ...s, latest: PRODUCTS.filter((p) => s.latest[p]).map((p) => ({ product: p, ...s.latest[p] })) }))
    .sort((a, b) => b.lastTs - a.lastTs);
}
