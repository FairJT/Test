// حالت نمایشی (npm run demo): بدون اتصال واقعی، برای دیدن و امتحان پنل.
const SAMPLE = [
  ['whatsapp', '989121110000@s.whatsapp.net', 'علی رضایی', ['سلام، فردا جلسه ساعت چنده؟', 'فایل رو فرستادی؟']],
  ['whatsapp', '120363000000@g.us', 'گروه خانواده', ['شام کجا بریم؟', 'من دیرتر میام']],
  ['rubika', 'u0DemoUserGuidAAAAAAAAAAAAAAAAA', 'مریم احمدی', ['سفارش من کی ارسال میشه؟']],
  ['rubika', 'g0DemoGroupGuidAAAAAAAAAAAAAAAA', 'گروه همکاران', ['گزارش هفتگی آماده‌ست', 'ممنون']],
];

// گروه‌های قیمت نمایشی: [پیام‌رسان، شناسه، نام گروه، [فروشنده، پیام دیروز، پیام امروز]...]
const PRICE_GROUPS = [
  ['rubika', 'g0DemoTabarestanAAAAAAAAAAAAAAA', 'طبرستان', [
    ['پخش طبرستان', 'مرغ گرم ۱۲۸ موجودی ۲۰ تن\nشنیسل سینه ۲۲۵\nران ۱۴۸\nبارگیری ساری', 'قیمت امروز 🐔\nمرغ گرم ۱۲۶٬۰۰۰ موجودی ۲۵ تن\nشنیسل سینه ۲۲۰\nسینه با استخوان ۱۷۵\nران ۱۴۵\nبال و کتف ۹۵\nسنگدان ۱۱۰\nبارگیری ساری'],
    ['مرغ گلستان', 'ران ۱۴۶ | ۱۰ تن | بارگیری گرگان', 'ران ۱۴۳ | ۱۲ تن | بارگیری گرگان\nشنیسل ۲۱۹'],
  ]],
  ['rubika', 'g0DemoBazarAAAAAAAAAAAAAAAAAAAA', 'بازار مرغ شمال', [
    ['رضا', 'مرغ گرم ۱۳۰\nران ۱۵۰', 'مرغ گرم ۱۲۹ تا ۱۳۱\nفیله ۲۸۰\nران ۱۴۹\nبال ۹۸'],
    ['حسین', 'اکبر جوجه ۸۸', 'اکبر جوجه ۸۶ موجودی ۵ تن بارگیری قائمشهر\nمرغ مادر ۶۲'],
  ]],
  ['rubika', 'g0DemoAmolAAAAAAAAAAAAAAAAAAAAA', 'مرغ آمل', [
    ['پخش آمل', 'شنیسل سینه ۲۲۸', 'سینه بی استخوان ۲۲۳ هزار\nموجودی ۳ تن\nمحل بارگیری: آمل'],
  ]],
  ['rubika', 'g0DemoTehranAAAAAAAAAAAAAAAAAAA', 'پخش پروتئین تهران', [
    ['کیمیا پروتئین', 'جگر ۸۸\nدل ۷۰', 'جگر ۸۵\nدل ۷۲\nخرده و خمیر ۴۲\nسنگدان ۱۰۸\nبارگیری تهران'],
  ]],
  ['rubika', 'g0DemoSariAAAAAAAAAAAAAAAAAAAAA', 'کشتارگاه‌های ساری', [
    ['کشتارگاه نمونه', 'مرغ گرم ۱۲۷ موجودی ۴۰ تن', 'مرغ گرم 125,000 تومان موجودی ۳۰ تن\nبال و کتف ۹۹\nتحویل درب کشتارگاه ساری'],
  ]],
  ['rubika', 'g0DemoMonjamedAAAAAAAAAAAAAAAAA', 'منجمد و تازه', [
    ['سردخانه البرز', '❄️ منجمد\nمرغ ۱۰۵\nران ۱۲۰', '❄️ منجمد ❄️\nمرغ ۱۰۲ موجودی ۶۰ تن\nسینه با استخوان ۱۵۵\nران ۱۱۸\n\n🔥 تازه\nمرغ ۱۲۷\nبارگیری کرج'],
  ]],
];

export function createFake({ addMessage, setStatus }) {
  let n = 0;
  const seed = (platform) => {
    for (const [p, id, name, texts] of SAMPLE) {
      if (p !== platform) continue;
      texts.forEach((text, i) => addMessage(p, id, { id: `seed-${id}-${i}`, text, fromName: id.includes('g') && p === 'rubika' || id.endsWith('g.us') ? 'یکی از اعضا' : '', ts: Date.now() - (texts.length - i) * 60000 }, { unread: true, chatName: name, sub: p === 'whatsapp' && !id.endsWith('g.us') ? '+' + id.split('@')[0] : '' }));
    }
  };
  const seedPrices = (platform) => {
    const today = new Date(); today.setHours(9, 0, 0, 0);
    let n = 0;
    for (const [p, id, name, sellersList] of PRICE_GROUPS) {
      if (p !== platform) continue;
      sellersList.forEach(([seller, yest, tod], j) => {
        n++;
        const from = `u0demo${n}`;
        addMessage(p, id, { id: `py-${id}-${j}`, from, fromName: seller, text: yest, ts: today.getTime() - 86400000 + n * 420000 }, { chatName: name, sub: 'گروه' });
        addMessage(p, id, { id: `pt-${id}-${j}`, from, fromName: seller, text: tod, ts: Math.min(Date.now() - 60000, today.getTime() + n * 420000) }, { unread: true, chatName: name, sub: 'گروه' });
      });
    }
  };
  const make = (platform) => ({
    start() {
      setStatus(platform, 'connecting');
      setTimeout(() => { setStatus(platform, 'online', 'نمایشی'); seed(platform); seedPrices(platform); }, 800);
      setInterval(() => {
        const s = SAMPLE.filter((x) => x[0] === platform)[n++ % 2];
        addMessage(platform, s[1], { id: `live-${Date.now()}`, text: `پیام آزمایشی ${new Date().toLocaleTimeString('fa-IR')}`, ts: Date.now() }, { unread: true, chatName: s[2] });
      }, 45000);
    },
    async send(chat, text, to) {
      const id = chat || (platform === 'whatsapp' ? String(to).replace(/\D/g, '') + '@s.whatsapp.net' : String(to));
      addMessage(platform, id, { id: `out-${Date.now()}`, text, out: true, ts: Date.now() }, { chatName: to || undefined });
      return { chat: id };
    },
    async markRead() {},
    async pair() { return 'DEMO-1234'; },
    async logout() {},
    history: async () => ({}),
  });
  return { wa: make('whatsapp'), rubika: make('rubika') };
}
