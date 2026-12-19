// اجرا: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAnnouncements, collectOffers, bestByDay, allPrices, sellers, normalize, PRODUCTS } from '../prices.js';

const pick = (text) => parseAnnouncements(text).map((a) => [a.product, a.price]);
const full = (text) => parseAnnouncements(text).map((a) => [a.product, a.price, a.stock, a.location]);

test('فهرست محصول‌ها مثل برنامه', () => {
  assert.deepEqual(PRODUCTS, ['مرغ گرم', 'مرغ منجمد', 'اکبر جوجه', 'مرغ مادر', 'شنیسل سینه', 'سینه با استخوان',
    'ران', 'بال و کتف', 'فیله', 'سنگدان', 'جگر', 'دل', 'خرده و خمیر']);
});

test('قیمت به هزار تومان، همان‌طور که در آگهی نوشته شده', () => {
  assert.deepEqual(pick(`قیمت امروز
مرغ گرم ۱۲۵
شنیسل سینه ۲۲۰
ران ۱۴۵ هزار
بال و کتف: 98
سنگدان ۱۱۰٬۰۰۰ تومان
جگر 900,000 ریال
دل ۷۵
خرده و خمیر ۴۰
فیله ۲۸۰
سینه با استخوان ۱۷۵/۵`), [
    ['مرغ گرم', 125], ['شنیسل سینه', 220], ['ران', 145], ['بال و کتف', 98], ['سنگدان', 110],
    ['جگر', 90], ['دل', 75], ['خرده و خمیر', 40], ['فیله', 280], ['سینه با استخوان', 175.5],
  ]);
});

test('نام‌های دیگر هر محصول', () => {
  assert.deepEqual(pick(`سینه بی استخوان ۲۱۸
اکبرجوجه ۹۰
جوجه اکبر ۹۲
مرغ مادر ۶۵
دل و جگر ۸۰
بال ۹۵
مرغ منجمد ۱۰۲
خمیر مرغ ۳۸`), [
    ['شنیسل سینه', 218], ['اکبر جوجه', 90], ['اکبر جوجه', 92], ['مرغ مادر', 65],
    ['جگر', 80], ['بال و کتف', 95], ['مرغ منجمد', 102], ['خرده و خمیر', 38],
  ]);
});

test('منجمد در عنوان پیام، مرغ را «مرغ منجمد» می‌کند', () => {
  assert.deepEqual(pick(`❄️ منجمد
مرغ ۱۰۵
ران ۱۲۰
🔥 تازه
مرغ ۱۲۷`), [['مرغ منجمد', 105], ['ران', 120], ['مرغ گرم', 127]]);
});

test('موجودی (تن) و محل بارگیری', () => {
  assert.deepEqual(full(`مرغ گرم ۱۲۸ موجودی ۲۰ تن
بارگیری ساری`), [['مرغ گرم', 128, 20, 'ساری']]);
  assert.deepEqual(full(`شنیسل سینه ۲۲۵
موجودی: ۵ تن
محل بارگیری: تهران، جاده قدیم`), [['شنیسل سینه', 225, 5, 'تهران']]);
  assert.deepEqual(full('ران ۱۴۵ | ۸۰۰۰ کیلو | تحویل درب کشتارگاه بابل'), [['ران', 145, 8, 'کشتارگاه بابل']]);
  // چند محصول: موجودیِ کل پیام به هیچ‌کدام نسبت داده نمی‌شود، محل بارگیری به همه
  assert.deepEqual(full(`ران ۱۴۵
بال ۹۵
موجودی ۱۰ تن
بارگیری قم`), [['ران', 145, null, 'قم'], ['بال و کتف', 95, null, 'قم']]);
});

test('وزن، تلفن، تاریخ، ساعت و بازه', () => {
  assert.deepEqual(pick(`مرغ ۲ کیلویی ۱۲۸
شنیسل سینه ۲۱۵ تا ۲۲۰
ران 140-150
تاریخ ۱۴۰۵/۹/۲۸ ساعت ۱۰:۳۰
تماس: 09121234567`), [['مرغ گرم', 128], ['شنیسل سینه', 215], ['ران', 140]]);
});

test('قیمت در خط بعد، و کلمه‌های شبیه (تهران، ایران، دلار) محصول حساب نشوند', () => {
  assert.deepEqual(pick(`بال و کتف
۹۵`), [['بال و کتف', 95]]);
  assert.deepEqual(pick('ارسال به تهران و ایران ۵۰'), []);
  assert.deepEqual(pick('دلار ۹۰'), []);
});

test('حروف عربی و نیم‌فاصله', () => {
  assert.equal(normalize('سينه‌ي مرغ ١٢٣'), 'سینه ی مرغ 123');
  assert.deepEqual(pick('شنيسل سينه ٢٣٠'), [['شنیسل سینه', 230]]);
});

// ---------------------------------------------------------------- داشبورد
const T = (d, h) => Date.parse(`2026-12-${d}T${String(h).padStart(2, '0')}:00:00+03:30`);
const store = {
  chats: {
    'r:tab': { platform: 'rubika', id: 'tab', name: 'طبرستان' },
    'r:mon': { platform: 'rubika', id: 'mon', name: 'منجمد و تازه' },
  },
  messages: {
    'r:tab': [
      { id: '1', ts: T(18, 8), from: 'u0A', fromName: 'پخش علی', text: 'ران ۱۵۰ موجودی ۱۰ تن بارگیری ساری' },
      { id: '2', ts: T(18, 11), from: 'u0A', fromName: 'پخش علی', text: 'ران ۱۴۰ موجودی ۱۰ تن بارگیری ساری' },   // قیمت جدید همان فروشنده
      { id: '3', ts: T(18, 9), from: 'u0B', fromName: 'رضا', text: 'ران ۱۳۵' },
      { id: '4', ts: T(19, 9), from: 'u0A', fromName: 'پخش علی', text: 'ران ۱۶۰ موجودی ۲۰ تن بارگیری ساری' },
    ],
    'r:mon': [
      { id: '5', ts: T(18, 10), from: 'u0C', fromName: 'حسن', text: 'ران ۱۴۵ موجودی ۳ تن\nبارگیری تهران' },
      { id: '6', ts: T(19, 10), from: 'u0C', fromName: 'حسن', text: 'ران ۱۵۵\nبال ۹۰' },
    ],
  },
};
const offers = collectOffers({ store, groups: ['r:tab', 'r:mon'], days: 3, now: T(19, 20) });

test('بهترین قیمت برای هر روز جدا (نه کمترینِ کل بازه)', () => {
  const days = bestByDay(offers, { product: 'ران' });
  assert.deepEqual(days.map((d) => [d.day, d.best.price, d.best.seller]), [
    ['2026-12-19', 155, 'حسن'],
    ['2026-12-18', 135, 'رضا'],
  ]);
});

test('هر فروشنده یک بار: آخرین اعلام هر فروشنده در هر روز', () => {
  const once = bestByDay(offers, { product: 'ران' })[1];
  assert.deepEqual(once.offers.map((o) => [o.seller, o.price]), [['رضا', 135], ['پخش علی', 140], ['حسن', 145]]);
  const all = bestByDay(offers, { product: 'ران', oncePerSeller: false })[1];
  assert.equal(all.offers.length, 4);
});

test('فیلترهای حداقل موجودی، فقط با موجودی و محل بارگیری', () => {
  const p = (f) => bestByDay(offers, { product: 'ران', ...f }).map((d) => [d.day, d.offers.map((o) => o.price)]);
  assert.deepEqual(p({ minStock: 5 }), [['2026-12-19', [160]], ['2026-12-18', [140]]]);
  assert.deepEqual(p({ onlyStock: true }), [['2026-12-19', [160]], ['2026-12-18', [140, 145]]]);
  assert.deepEqual(p({ location: 'تهران' }), [['2026-12-18', [145]]]);
});

test('بازه‌ی امروز', () => {
  const today = collectOffers({ store, groups: ['r:tab', 'r:mon'], days: 1, now: T(19, 20) });
  assert.deepEqual([...new Set(today.map((o) => o.day))], ['2026-12-19']);
});

test('همه‌ی قیمت‌ها و اعلام‌کننده‌ها', () => {
  assert.deepEqual(allPrices(offers, { product: 'ران' }, 'price').map((o) => o.price), [135, 140, 145, 150, 155, 160]);
  assert.equal(allPrices(offers).length, 7);
  const s = sellers(offers);
  assert.deepEqual(s.map((x) => [x.seller, x.count]), [['حسن', 3], ['پخش علی', 3], ['رضا', 1]]);
  assert.deepEqual(s[0].latest.map((l) => [l.product, l.price]), [['ران', 155], ['بال و کتف', 90]]);
});
