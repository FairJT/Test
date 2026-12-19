// اجرا: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrices, computePrices, normalize } from '../prices.js';

const pick = (text) => parsePrices(text).map((p) => [p.item, p.variant, p.price]);

test('شکل‌های رایج نوشتن قیمت', () => {
  assert.deepEqual(pick(`قیمت امروز
مرغ کامل ۱۲۵۰۰۰
سینه بی‌استخوان ۲۲۰
ران ۱۴۵ هزار
بال: 98
سنگدان ۱۱۰٬۰۰۰ تومان
جگر 900,000 ریال`), [
    ['مرغ کامل', '', 125000],
    ['فیله سینه', '', 220000],
    ['ران', '', 145000],
    ['بال', '', 98000],
    ['سنگدان', '', 110000],
    ['جگر', '', 90000],
  ]);
});

test('منجمد و تازه از عنوان و از خود خط', () => {
  assert.deepEqual(pick(`🔹 منجمد 🔹
سینه با استخوان ۱۸۰
ران ۱۲۰
مرغ گرم ۱۳۵`), [
    ['سینه با استخوان', 'منجمد', 180000],
    ['ران', 'منجمد', 120000],
    ['مرغ کامل', '', 135000],
  ]);
});

test('وزن، تعداد، تلفن و بازه‌ی قیمت', () => {
  assert.deepEqual(pick(`مرغ ۲ کیلویی ۱۲۸
فیله سینه ۲۱۵ تا ۲۲۰
ران 140-150
سفارش: 09121234567`), [
    ['مرغ کامل', '', 128000],
    ['فیله سینه', '', 215000],
    ['ران', '', 140000],
  ]);
});

test('قیمت در خط بعد، و کلمه‌های شبیه (تهران، ایران) قطعه حساب نشوند', () => {
  assert.deepEqual(pick(`پخش مرغ تهران و ایران
بال و کتف
۹۵`), [['بال', '', 95000]]);
  assert.deepEqual(pick('ارسال به تهران ۵۰۰۰۰'), []);
});

test('حروف عربی و نیم‌فاصله', () => {
  assert.equal(normalize('سينه‌ي مرغ ١٢٣'), 'سینه ی مرغ 123');
  assert.deepEqual(pick('فيله سينه ٢٣٠'), [['فیله سینه', '', 230000]]);
});

test('کمترین قیمت هر قطعه برای هر روز جدا، و آخرین قیمت هر فروشنده', () => {
  const day1 = Date.parse('2026-12-18T08:00:00+03:30'), day2 = Date.parse('2026-12-19T08:00:00+03:30');
  const store = {
    chats: { 'w:a': { platform: 'whatsapp', id: 'a', name: 'طبرستان' }, 'r:b': { platform: 'rubika', id: 'b', name: 'منجمد و تازه' } },
    messages: {
      'w:a': [
        { id: '1', ts: day1, text: 'ران ۱۵۰\nبال ۹۰' },
        { id: '2', ts: day1 + 3600e3, text: 'ران ۱۴۰' },          // همان فروشنده، قیمت جدیدتر
        { id: '3', ts: day2, text: 'ران ۱۶۰' },
      ],
      'r:b': [
        { id: '4', ts: day1, text: 'ران ۱۴۵\nبال ۸۵' },
        { id: '5', ts: day2, text: 'ران ۱۵۵' },
      ],
    },
  };
  const days = computePrices({ store, keyOf: (p, i) => p + ':' + i, groups: ['w:a', 'r:b'], days: 100000 });
  assert.deepEqual(days.map((d) => d.day), ['2026-12-19', '2026-12-18']);
  const best = (d, item) => { const it = d.items.find((x) => x.item === item); return [it.best.price, it.best.chatName]; };
  assert.deepEqual(best(days[1], 'ران'), [140000, 'طبرستان']);        // روز اول
  assert.deepEqual(best(days[1], 'بال'), [85000, 'منجمد و تازه']);
  assert.deepEqual(best(days[0], 'ران'), [155000, 'منجمد و تازه']);   // روز دوم جدا حساب شده
  assert.equal(days[1].items.find((x) => x.item === 'ران').offers.length, 2);
});
