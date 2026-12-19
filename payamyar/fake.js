// حالت نمایشی (npm run demo): بدون اتصال واقعی، برای دیدن و امتحان پنل.
const SAMPLE = [
  ['whatsapp', '989121110000@s.whatsapp.net', 'علی رضایی', ['سلام، فردا جلسه ساعت چنده؟', 'فایل رو فرستادی؟']],
  ['whatsapp', '120363000000@g.us', 'گروه خانواده', ['شام کجا بریم؟', 'من دیرتر میام']],
  ['rubika', 'u0DemoUserGuidAAAAAAAAAAAAAAAAA', 'مریم احمدی', ['سفارش من کی ارسال میشه؟']],
  ['rubika', 'g0DemoGroupGuidAAAAAAAAAAAAAAAA', 'گروه همکاران', ['گزارش هفتگی آماده‌ست', 'ممنون']],
];

export function createFake({ addMessage, setStatus }) {
  let n = 0;
  const seed = (platform) => {
    for (const [p, id, name, texts] of SAMPLE) {
      if (p !== platform) continue;
      texts.forEach((text, i) => addMessage(p, id, { id: `seed-${id}-${i}`, text, fromName: id.includes('g') && p === 'rubika' || id.endsWith('g.us') ? 'یکی از اعضا' : '', ts: Date.now() - (texts.length - i) * 60000 }, { unread: true, chatName: name, sub: p === 'whatsapp' && !id.endsWith('g.us') ? '+' + id.split('@')[0] : '' }));
    }
  };
  const make = (platform) => ({
    start() {
      setStatus(platform, 'connecting');
      setTimeout(() => { setStatus(platform, 'online', 'نمایشی'); seed(platform); }, 800);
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
