// قیمت‌ها: پیام‌های گروه‌های انتخاب‌شده را می‌خواند، قیمت مرغ و قطعات را پیدا می‌کند
// و برای هر روز و هر قطعه، کمترین قیمت را جدا حساب می‌کند.

// کلمه‌ی کامل: جاوااسکریپت \b را برای حروف فارسی نمی‌فهمد.
const B = '(?:^|[\\s:،؛\\-–(/])', E = '(?=$|[\\s:،؛\\-–)/.\\d])';
const W = (src) => new RegExp(B + '(?:' + src + ')' + E);

// ترتیب مهم است: عبارت‌های دقیق‌تر اول می‌آیند (مثلاً «سینه بی استخوان» قبل از «سینه»).
// متن قبلاً normalize شده: «ي/ك» یکسان و نیم‌فاصله به فاصله تبدیل شده است.
export const ITEMS = [
  { name: 'مرغ زنده', re: W('مرغ\\s*زنده|زنده') },
  { name: 'فیله مینیون', re: W('فیله\\s*مینیون|مینیون') },
  { name: 'فیله سینه', re: W('فیله\\s*سینه|سینه\\s*(?:بی|بدون)\\s*استخوان|فیله|شنیسل') },
  { name: 'سینه با استخوان', re: W('سینه(?:\\s*(?:با|کامل)\\s*استخوان|\\s*کامل)?') },
  { name: 'ران بی‌استخوان', re: W('ران\\s*(?:بی|بدون)\\s*استخوان|گوشت\\s*ران') },
  { name: 'ران', re: W('ران(?:\\s*(?:کامل|با\\s*کمر|مرغ))?|مچ\\s*ران|ساق') },
  { name: 'بال', re: W('بال(?:\\s*(?:و\\s*کتف|کامل|ساده))?|کتف') },
  { name: 'سنگدان', re: W('سنگدان') },
  { name: 'جگر', re: W('جگر|دل\\s*و\\s*جگر') },
  { name: 'پا', re: W('پاچه|پنجه|پا') },
  { name: 'گردن', re: W('گردن') },
  { name: 'کمر', re: W('کمر|لاشه\\s*بی\\s*ران') },
  { name: 'مرغ کامل', re: W('مرغ(?:\\s*(?:کامل|گرم|تازه|منجمد|بسته\\s*بندی|فله|درجه\\s*\\S+))?|لاشه') },
];

const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';

export function normalize(s) {
  return String(s || '')
    .replace(/[۰-۹]/g, (d) => FA.indexOf(d))
    .replace(/[٠-٩]/g, (d) => AR.indexOf(d))
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه')
    .replace(/[\u200c\u200f\u200e\u0640]/g, ' ')        // نیم‌فاصله، علامت‌های جهت، کشیده
    .replace(/[\u064B-\u0652]/g, '')                     // اعراب
    .replace(/(\d)[٬,،'](?=\d{3}\b)/g, '$1')              // جداکننده‌ی هزارگان
    .replace(/(\d)\.(?=\d{3}\b)/g, '$1')                 // 125.000
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// عددهای یک خط را با واحدشان برمی‌گرداند و مقدارها و وزن‌ها را کنار می‌گذارد.
function numbersIn(line) {
  const out = [];
  const re = /(\d+(?:\/\d+)?)\s*(هزار\s*تومان|هزارتومان|هزار|تومان|تومن|ت(?=\s|$)|ریال|کیلویی|کیلو|کیلوگرم|گرمی|گرم|عدد|کارتن|بسته|درصد|%|تن)?/g;
  let m;
  while ((m = re.exec(line))) {
    const raw = m[1];
    const unit = (m[2] || '').replace(/\s/g, '');
    if (/^(کیلویی|کیلو|کیلوگرم|گرمی|گرم|عدد|کارتن|بسته|درصد|%|تن)$/.test(unit)) continue;   // مقدار/وزن، نه قیمت
    if (/^0\d{9,}/.test(raw) || raw.length >= 10) continue;                                  // شماره تلفن
    const before = line.slice(Math.max(0, m.index - 6), m.index);
    if (/(سایز|سایر|وزن|کد|شماره)\s*$/.test(before)) continue;
    let v = parseFloat(raw.replace('/', '.'));
    if (unit === 'ریال') v = v / 10;
    else if (unit.startsWith('هزار')) v = v * 1000;
    else if (v < 1000) v = v * 1000;          // «۲۲۰» در پیام قیمت یعنی ۲۲۰ هزار تومان
    out.push({ v: Math.round(v), index: m.index, end: m.index + m[0].length });
  }
  return out;
}

const MIN_PRICE = 10_000, MAX_PRICE = 10_000_000;   // تومان برای هر کیلو

// قیمت یک خط: آخرین عدد معتبر؛ برای بازه (۲۱۵ تا ۲۲۰ یا 215-220) کمترینِ بازه.
function priceOf(line) {
  const nums = numbersIn(line).filter((n) => n.v >= MIN_PRICE && n.v <= MAX_PRICE);
  if (!nums.length) return null;
  const last = nums[nums.length - 1];
  const prev = nums[nums.length - 2];
  if (prev && /^\s*(-|–|تا|الی|\/)\s*$/.test(line.slice(prev.end, last.index))) return Math.min(prev.v, last.v);
  return last.v;
}

function itemOf(line) {
  for (const it of ITEMS) if (it.re.test(line)) return it.name;
  return null;
}

const variantOf = (s) => (/منجمد|یخ\s*زده|فریز/.test(s) ? 'منجمد' : /تازه|مرغ\s*گرم/.test(s) ? 'تازه' : '');

// «تازه» حالت عادی مرغ است؛ فقط «منجمد» جدا نشان داده می‌شود.
const fix = (v) => (v === 'منجمد' ? 'منجمد' : '');

// متن یک پیام → فهرست قیمت‌ها: [{ item, variant, price, line }]
export function parsePrices(text) {
  const lines = normalize(text).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const results = [];
  let header = '';         // «منجمد» یا «تازه» که در عنوان پیام آمده و برای خط‌های بعد هم صدق می‌کند
  let pending = null;      // قطعه‌ای که قیمتش در خط بعد آمده
  for (const line of lines) {
    const item = itemOf(line);
    const price = priceOf(line);
    const v = variantOf(line);
    if (!item && !price && v) { header = v; continue; }
    if (item && price) {
      results.push({ item, variant: fix(v || header), price, line });
      pending = null;
    } else if (item) {
      pending = { item, variant: fix(v || header), line };
    } else if (price && pending) {
      results.push({ ...pending, price, line: pending.line + ' ' + line });
      pending = null;
    }
  }
  return results;
}

// کلید روز به وقت تهران، مثل 2026-12-19
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayKey = (ts) => dayFmt.format(new Date(ts));

const ORDER = ITEMS.map((i) => i.name);

// همه‌ی پیام‌های گروه‌های انتخابی → روزها، هر روز با بهترین قیمت هر قطعه.
export function computePrices({ store, keyOf, groups, days = 14 }) {
  const byDay = new Map();
  const since = Date.now() - days * 86400000;
  for (const gk of groups) {
    const chat = store.chats[gk];
    if (!chat) continue;
    for (const m of store.messages[gk] || []) {
      if (m.ts < since || !m.text) continue;
      for (const p of parsePrices(m.text)) {
        const d = dayKey(m.ts);
        const key = p.item + (p.variant ? ' · ' + p.variant : '');
        if (!byDay.has(d)) byDay.set(d, new Map());
        const items = byDay.get(d);
        if (!items.has(key)) items.set(key, { item: p.item, variant: p.variant, key, offers: [] });
        items.get(key).offers.push({
          price: p.price, line: p.line, ts: m.ts, msgId: m.id,
          platform: chat.platform, chat: chat.id, chatName: chat.name, fromName: m.fromName || '',
        });
      }
    }
  }
  return [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([day, items]) => ({
      day,
      items: [...items.values()]
        .map((it) => {
          // از هر فروشنده فقط آخرین قیمتِ آن روز حساب شود (قیمت‌ها در طول روز عوض می‌شوند)
          const latest = new Map();
          for (const o of it.offers.sort((a, b) => a.ts - b.ts)) latest.set(`${o.chat}|${o.fromName}`, o);
          const offers = [...latest.values()].sort((a, b) => a.price - b.price || a.ts - b.ts);
          return { item: it.item, variant: it.variant, key: it.key, best: offers[0], offers };
        })
        .sort((a, b) => ORDER.indexOf(a.item) - ORDER.indexOf(b.item) || a.variant.localeCompare(b.variant, 'fa')),
    }));
}
