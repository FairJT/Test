// پیام‌یار: پنل محلی برای خواندن و ارسال پیام واتس‌اپ و روبیکا.
// فقط روی 127.0.0.1 گوش می‌دهد؛ از مرورگر همان گوشی باز کنید: http://127.0.0.1:8080
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PRODUCTS, parseAnnouncements, collectOffers, bestByDay, allPrices, sellers } from './prices.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(ROOT, 'data');
const PORT = Number(process.env.PAYAMYAR_PORT || 8080);
const FAKE = process.env.PAYAMYAR_FAKE === '1';
const MAX_PER_CHAT = 300;
fs.mkdirSync(DATA, { recursive: true });

const log = (...a) => console.log(new Date().toLocaleTimeString('fa-IR'), ...a);

// ---------------------------------------------------------------- ذخیره‌سازی
const STORE_FILE = path.join(DATA, 'store.json');
const store = { chats: {}, messages: {} };
try { Object.assign(store, JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'))); } catch {}
// تنظیمات: گروه‌هایی که قیمت از آن‌ها خوانده می‌شود (کلید مثل rubika:g0...)
const CONFIG_FILE = path.join(DATA, 'config.json');
const config = { priceGroups: null };
try { Object.assign(config, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))); } catch {}
const saveConfig = () => fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 1));
// تا وقتی کاربر خودش گروه انتخاب نکرده، این نام‌ها پیشنهاد می‌شوند
const DEFAULT_GROUP_NAMES = (process.env.PAYAMYAR_PRICE_GROUPS || 'طبرستان,منجمد و تازه').split(',').map((x) => x.trim()).filter(Boolean);
const isGroupChat = (c) => c.platform === 'whatsapp' ? c.id.endsWith('@g.us') : /^[gc]0/.test(c.id);
function priceGroups() {
  if (Array.isArray(config.priceGroups)) return config.priceGroups.filter((k) => store.chats[k]);
  const norm = (t) => String(t || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ');
  return Object.entries(store.chats)
    .filter(([, c]) => isGroupChat(c) && DEFAULT_GROUP_NAMES.some((n) => norm(c.name).includes(norm(n))))
    .map(([k]) => k);
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = STORE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store));
    fs.renameSync(tmp, STORE_FILE);
  }, 1000);
}

const status = { whatsapp: 'off', rubika: 'off', whatsappDetail: '', rubikaDetail: '' };
const keyOf = (platform, id) => `${platform}:${id}`;
const publicChat = (c) => ({ platform: c.platform, id: c.id, name: c.name, unread: c.unread, lastText: c.lastText, lastTs: c.lastTs, sub: c.sub || '' });
const publicMsg = ({ key, ...m }) => m;

function upsertChat(platform, id, fields = {}) {
  const k = keyOf(platform, id);
  const c = store.chats[k] || (store.chats[k] = { platform, id, name: id, unread: 0, lastText: '', lastTs: 0 });
  for (const [f, v] of Object.entries(fields)) if (v !== undefined && v !== null && v !== '') c[f] = v;
  save();
  return c;
}

// پیام تازه یا قدیمی را اضافه می‌کند. unread=true یعنی پیام دریافتیِ خوانده‌نشده.
function addMessage(platform, chatId, msg, { unread = false, chatName, sub, silent = false } = {}) {
  const k = keyOf(platform, chatId);
  const list = store.messages[k] || (store.messages[k] = []);
  if (msg.id && list.some((m) => m.id === msg.id)) return false;
  const m = { id: String(msg.id || Date.now()), from: msg.from || '', fromName: msg.fromName || '', text: msg.text || '', ts: msg.ts || Date.now(), out: !!msg.out, seen: !unread };
  if (msg.key) m.key = msg.key;
  list.push(m);
  list.sort((a, b) => a.ts - b.ts);
  if (list.length > MAX_PER_CHAT) list.splice(0, list.length - MAX_PER_CHAT);
  const c = upsertChat(platform, chatId, { name: chatName, sub });
  if (m.ts >= (c.lastTs || 0)) { c.lastTs = m.ts; c.lastText = (m.out ? 'شما: ' : '') + m.text; }
  if (unread) c.unread = (c.unread || 0) + 1;
  save();
  if (!silent) broadcast({ type: 'message', platform, chat: publicChat(c), message: publicMsg(m) });
  if (unread && !silent) notify(platform, c, m);
  if (!silent && priceGroups().includes(k) && parseAnnouncements(m.text).length) broadcast({ type: 'prices' });
  return true;
}

// اعلان اندروید با برنامه‌ی Termux:API (اختیاری). با PAYAMYAR_NOTIFY=1 روشن می‌شود.
let canNotify = null;
function notify(platform, chat, m) {
  if (FAKE || process.env.PAYAMYAR_NOTIFY !== '1') return;   // پیش‌فرض خاموش
  if (canNotify === null) {
    canNotify = (process.env.PATH || '').split(':').some((d) => d && fs.existsSync(path.join(d, 'termux-notification')));
  }
  if (!canNotify) return;
  const title = `${platform === 'whatsapp' ? 'واتس‌اپ' : 'روبیکا'} · ${chat.name}`;
  const body = (m.fromName ? m.fromName + ': ' : '') + m.text;
  const p = spawn('termux-notification', ['--id', `payamyar-${platform}-${chat.id}`.slice(0, 60), '--title', title, '--content', body.slice(0, 300),
    '--group', 'payamyar', '--action', `termux-open-url http://127.0.0.1:${PORT}`], { stdio: 'ignore' });
  p.on('error', () => { canNotify = false; });
}

function setStatus(platform, s, detail = '') {
  status[platform] = s;
  status[platform + 'Detail'] = detail;
  broadcast({ type: 'status', status });
  log(`[${platform}]`, s, detail);
}

// ---------------------------------------------------------------- رویدادهای زنده (SSE)
const clients = new Set();
function broadcast(ev) {
  const line = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of clients) res.write(line);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25000);

// ---------------------------------------------------------------- روبیکا (پل پایتون)
function createRubika() {
  let proc = null, buf = '', reqId = 0, retry = 2000, stopped = false;
  const pending = new Map();
  const py = process.env.PYTHON || 'python';

  function start() {
    if (!fs.existsSync(path.join(DATA, 'rubika.rp'))) {
      setStatus('rubika', 'need_login', 'یک بار در Termux بزنید: ./login-rubika.sh');
      setTimeout(start, 15000);
      return;
    }
    setStatus('rubika', 'connecting');
    proc = spawn(py, [path.join(ROOT, 'rubika_bridge.py'), 'run', '--data', DATA], { stdio: ['pipe', 'pipe', 'pipe'] });
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) { try { onEvent(JSON.parse(line)); } catch { log('[rubika] خط نامعتبر:', line.slice(0, 200)); } }
      }
    });
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (d) => process.env.PAYAMYAR_DEBUG && process.stderr.write('[rubika] ' + d));
    proc.on('exit', (code) => {
      proc = null;
      for (const { reject } of pending.values()) reject(new Error('اتصال روبیکا قطع شد'));
      pending.clear();
      if (stopped) return;
      if (status.rubika !== 'need_login') setStatus('rubika', 'reconnecting', `خروج با کد ${code}؛ تلاش دوباره`);
      setTimeout(start, retry);
      retry = Math.min(retry * 2, 60000);
    });
  }

  function onEvent(ev) {
    switch (ev.type) {
      case 'status':
        if (ev.status === 'online') { retry = 2000; setTimeout(fetchPriceHistory, 3000); }
        setStatus('rubika', ev.status, ev.detail || '');
        break;
      case 'chat':
        upsertChat('rubika', ev.chat.id, { name: ev.chat.name, sub: ev.chat.sub });
        if (ev.chat.unread !== undefined) store.chats[keyOf('rubika', ev.chat.id)].unread = ev.chat.unread;
        if (ev.chat.lastTs) Object.assign(store.chats[keyOf('rubika', ev.chat.id)], { lastTs: ev.chat.lastTs, lastText: ev.chat.lastText || '' });
        broadcast({ type: 'chat', chat: publicChat(store.chats[keyOf('rubika', ev.chat.id)]) });
        break;
      case 'message':
        addMessage('rubika', ev.chat, ev.message, { unread: !!ev.unread, chatName: ev.chatName, silent: !!ev.history });
        break;
      case 'result': {
        const p = pending.get(ev.req);
        if (p) { pending.delete(ev.req); ev.ok ? p.resolve(ev.data) : p.reject(new Error(ev.error || 'خطا')); }
        break;
      }
    }
  }

  function call(cmd, args) {
    if (!proc) return Promise.reject(new Error('روبیکا وصل نیست'));
    const req = ++reqId;
    return new Promise((resolve, reject) => {
      pending.set(req, { resolve, reject });
      proc.stdin.write(JSON.stringify({ cmd, req, ...args }) + '\n');
      setTimeout(() => { if (pending.delete(req)) reject(new Error('پاسخی از روبیکا نیامد')); }, 30000);
    });
  }

  return {
    start,
    stop() { stopped = true; proc?.kill(); },
    async send(chat, text, to) {
      const r = await call('send', { chat, text, to });
      addMessage('rubika', r.chat, { id: r.id, text, out: true, ts: Date.now() }, { chatName: r.chatName });
      return r;
    },
    async markRead(chat) {
      const list = store.messages[keyOf('rubika', chat)] || [];
      const last = [...list].reverse().find((m) => !m.out);
      if (last) await call('seen', { chat, mid: last.id });
    },
    history: (chat) => call('history', { chat }),
  };
}

// ---------------------------------------------------------------- راه‌اندازی
let wa, rubika;
if (FAKE) {
  const { createFake } = await import('./fake.js');
  ({ wa, rubika } = createFake({ addMessage, setStatus, store, keyOf }));
} else {
  if (process.env.PAYAMYAR_WHATSAPP === '1') {
    const { createWhatsApp } = await import('./wa.js');
    wa = createWhatsApp({ dataDir: DATA, addMessage, upsertChat, setStatus, store, keyOf, broadcast, publicChat, log });
  }
  rubika = createRubika();
}
// قیمت‌ها از روبیکا خوانده می‌شوند؛ واتس‌اپ فقط با PAYAMYAR_WHATSAPP=1 روشن می‌شود
if (process.env.PAYAMYAR_WHATSAPP !== '1') {
  const off = async () => { throw new Error('واتس‌اپ خاموش است (برای روشن کردن: PAYAMYAR_WHATSAPP=1 ./start.sh)'); };
  wa = { start: () => setStatus('whatsapp', 'disabled'), send: off, markRead: off, pair: off, logout: off };
}
wa.start();
rubika.start();

// اعلام در N روز اخیر هست؟ (N=1 یعنی امروز، به وقت تهران)
const tehranDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' });
function collectOffersSince(o, days) {
  const start = Date.parse(tehranDay.format(new Date()) + 'T00:00:00+03:30') - (days - 1) * 86400000;
  return o.ts >= start;
}

const priceState = { lastCheck: 0 };
setInterval(() => { if (status.rubika === 'online') fetchPriceHistory().catch(() => {}); }, 30 * 60000);
// پیام‌های قبلیِ گروه‌های قیمت در روبیکا را می‌گیرد تا قیمت‌های امروز کامل باشد
async function fetchPriceHistory() {
  priceState.lastCheck = Date.now();
  for (const k of priceGroups()) {
    const c = store.chats[k];
    if (c?.platform !== 'rubika') continue;
    await rubika.history(c.id).catch(() => {});
  }
  broadcast({ type: 'prices' });
}

function markReadLocal(platform, chat) {
  const k = keyOf(platform, chat);
  if (store.chats[k]) store.chats[k].unread = 0;
  for (const m of store.messages[k] || []) m.seen = true;
  save();
  if (store.chats[k]) broadcast({ type: 'chat', chat: publicChat(store.chats[k]) });
}

// ---------------------------------------------------------------- HTTP
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { reject(new Error('JSON نامعتبر')); } });
  });
}

const historyAsked = new Set();
const server = http.createServer(async (req, res) => {
  // فقط درخواست‌های خود گوشی؛ جلوی سایت‌های دیگر (DNS rebinding و CSRF) را می‌گیرد.
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  if (!['127.0.0.1', 'localhost'].includes(host)) return json(res, 403, { error: 'forbidden host' });
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'POST' && req.headers['x-payamyar'] !== '1') return json(res, 403, { error: 'missing header' });

    if (url.pathname === '/api/state') {
      const chats = Object.values(store.chats).map(publicChat).sort((a, b) => b.lastTs - a.lastTs);
      return json(res, 200, { status, chats, fake: FAKE });
    }
    if (url.pathname === '/api/messages') {
      const platform = url.searchParams.get('platform'), chat = url.searchParams.get('chat');
      const k = keyOf(platform, chat);
      // روبیکا تاریخچه را از سرور می‌گیرد اگر اینجا چیزی نداریم.
      if ((store.messages[k] || []).length < 5 && platform === 'rubika' && !historyAsked.has(k)) {
        historyAsked.add(k);
        await rubika.history(chat).catch(() => historyAsked.delete(k));
      }
      return json(res, 200, { messages: (store.messages[k] || []).map(publicMsg) });
    }
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify({ type: 'status', status })}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/send' && req.method === 'POST') {
      const { platform, chat, to, text } = await readBody(req);
      if (!text || !String(text).trim()) return json(res, 400, { error: 'متن خالی است' });
      const api = platform === 'whatsapp' ? wa : platform === 'rubika' ? rubika : null;
      if (!api) return json(res, 400, { error: 'پیام‌رسان نامعتبر' });
      const r = await api.send(chat, String(text), to);
      return json(res, 200, { ok: true, chat: r.chat });
    }
    if (url.pathname === '/api/read' && req.method === 'POST') {
      const { platform, chat } = await readBody(req);
      const api = platform === 'whatsapp' ? wa : rubika;
      await api.markRead(chat).catch((e) => log(`[${platform}] خوانده‌شده نشد:`, e.message));
      markReadLocal(platform, chat);
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/wa/pair' && req.method === 'POST') {
      const { phone } = await readBody(req);
      return json(res, 200, { code: await wa.pair(phone) });
    }
    if (url.pathname === '/api/prices') {
      const q = url.searchParams;
      const days = Math.min(Math.max(Number(q.get('days')) || 3, 1), 30);
      const groups = priceGroups();
      const filters = {
        product: q.get('product') || '',
        minStock: Number(q.get('minStock')) || 0,
        location: q.get('location') || '',
        onlyStock: q.get('onlyStock') === '1',
        oncePerSeller: q.get('once') !== '0',
      };
      const offers30 = collectOffers({ store, groups, days: 30 });
      const offers = days === 30 ? offers30 : offers30.filter((o) => collectOffersSince(o, days));
      const view = q.get('view') || 'best';
      const data = view === 'all' ? allPrices(offers, filters, q.get('sort') || 'new').slice(0, 500)
        : view === 'sellers' ? sellers(offers)
        : bestByDay(offers, filters);
      return json(res, 200, {
        products: PRODUCTS,
        groups: groups.map((k) => publicChat(store.chats[k])),
        summary: {
          now: Date.now(),
          lastPriceTs: offers30[0]?.ts || 0,
          count30: offers30.length,
          sellers30: new Set(offers30.map((o) => o.sellerKey)).size,
          count: offers.length,
          lastCheck: priceState.lastCheck,
        },
        view, data,
      });
    }
    if (url.pathname === '/api/prices/refresh' && req.method === 'POST') {
      await fetchPriceHistory();
      return json(res, 200, { ok: true, lastCheck: priceState.lastCheck });
    }
    if (url.pathname === '/api/price-groups') {
      if (req.method === 'POST') {
        const { groups } = await readBody(req);
        if (!Array.isArray(groups)) return json(res, 400, { error: 'groups لازم است' });
        config.priceGroups = groups.filter((k) => typeof k === 'string' && store.chats[k]);
        saveConfig();
        fetchPriceHistory().catch(() => {});
        return json(res, 200, { ok: true });
      }
      const selected = new Set(priceGroups());
      const all = Object.entries(store.chats).filter(([, c]) => isGroupChat(c))
        .map(([k, c]) => ({ key: k, ...publicChat(c), selected: selected.has(k) }))
        .sort((a, b) => b.selected - a.selected || b.lastTs - a.lastTs);
      return json(res, 200, { groups: all, custom: Array.isArray(config.priceGroups) });
    }
    if (url.pathname === '/api/wa/logout' && req.method === 'POST') {
      await wa.logout();
      return json(res, 200, { ok: true });
    }

    // فایل‌های ثابت
    let file = url.pathname === '/' ? '/index.html' : url.pathname;
    file = path.normalize(path.join(ROOT, 'public', file));
    if (!file.startsWith(path.join(ROOT, 'public') + path.sep) || !fs.existsSync(file)) return json(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    log('خطا:', e.message);
    json(res, 500, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  log(`داشبورد قیمت آماده است: http://127.0.0.1:${PORT}${FAKE ? '  (حالت نمایشی)' : ''}`);
});

function shutdown() {
  log('در حال خاموش شدن...');
  rubika.stop?.();
  wa.stop?.();
  clearTimeout(saveTimer);
  try { fs.writeFileSync(STORE_FILE, JSON.stringify(store)); } catch {}
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
