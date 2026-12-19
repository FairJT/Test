// حالت نمایشی (npm run demo): بدون اتصال واقعی، برای دیدن و امتحان پنل.
const SAMPLE = [
  ['whatsapp', '989121110000@s.whatsapp.net', 'علی رضایی', ['سلام، فردا جلسه ساعت چنده؟', 'فایل رو فرستادی؟']],
  ['whatsapp', '120363000000@g.us', 'گروه خانواده', ['شام کجا بریم؟', 'من دیرتر میام']],
  ['rubika', 'u0DemoUserGuidAAAAAAAAAAAAAAAAA', 'مریم احمدی', ['سفارش من کی ارسال میشه؟']],
  ['rubika', 'g0DemoGroupGuidAAAAAAAAAAAAAAAA', 'گروه همکاران', ['گزارش هفتگی آماده‌ست', 'ممنون']],
];

// گروه‌های قیمت نمایشی: [پیام‌رسان، شناسه، نام، فرستنده، پیام دیروز، پیام امروز]
const PRICE_GROUPS = [
  ['rubika', 'g0DemoTabarestanAAAAAAAAAAAAAAA', 'طبرستان', 'پخش طبرستان', 'قیمت امروز\nمرغ کامل ۱۲۸\nفیله سینه ۲۲۵\nران ۱۴۸\nبال ۹۶', 'قیمت امروز 🐔\nمرغ کامل ۱۲۶٬۰۰۰\nفیله سینه ۲۲۰\nسینه با استخوان ۱۷۵\nران ۱۴۵\nبال و کتف ۹۵\nسنگدان ۱۱۰'],
  ['whatsapp', '120363111111@g.us', 'پخش مرغ شمال', 'رضا', 'مرغ گرم ۱۳۰\nران ۱۵۰\nبال ۹۴', 'مرغ گرم ۱۲۹ تا ۱۳۱\nفیله ۲۱۸\nران ۱۴۹\nبال ۹۸'],
  ['rubika', 'g0DemoMorghAmolAAAAAAAAAAAAAAAA', 'مرغ آمل', '', 'سینه ۱۸۰\nران ۱۴۶', 'سینه بی استخوان ۲۲۳ هزار\nران ۱۴۲\nجگر ۸۵'],
  ['whatsapp', '120363222222@g.us', 'بازار مرغ ساری', 'حسین', 'مرغ کامل ۱۲۷\nبال ۹۲', 'مرغ کامل 125,000 تومان\nبال 99'],
  ['rubika', 'g0DemoPakhshAAAAAAAAAAAAAAAAAAA', 'پخش پروتئین', '', 'ران بی استخوان ۲۱۰', 'ران بی استخوان ۲۰۵\nفیله سینه ۲۲۸\nگردن ۴۵'],
  ['rubika', 'g0DemoMonjamedAAAAAAAAAAAAAAAAA', 'منجمد و تازه', '', '❄️ منجمد\nمرغ کامل ۱۰۵\nران ۱۲۰', '❄️ منجمد ❄️\nمرغ کامل ۱۰۲\nسینه با استخوان ۱۵۵\nران ۱۱۸\nبال ۸۰\n\n🔥 تازه\nمرغ گرم ۱۲۷'],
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
    PRICE_GROUPS.filter((g) => g[0] === platform).forEach(([p, id, name, from, yest, tod], i) => {
      addMessage(p, id, { id: `py-${id}`, text: yest, fromName: from, ts: today.getTime() - 86400000 + i * 600000 }, { chatName: name, sub: 'گروه' });
      addMessage(p, id, { id: `pt-${id}`, text: tod, fromName: from, ts: Math.min(Date.now() - 60000, today.getTime() + i * 600000) }, { unread: true, chatName: name, sub: 'گروه' });
    });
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
