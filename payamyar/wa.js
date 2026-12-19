// اتصال واتس‌اپ با Baileys (بدون مرورگر). اتصال با «کد اتصال» چون QR را نمی‌شود با همان گوشی اسکن کرد.
import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, Browsers, fetchLatestBaileysVersion,
  normalizeMessageContent, getContentType, isJidGroup, isJidBroadcast, isJidNewsletter,
} from '@whiskeysockets/baileys';

// شماره‌ی ایرانی یا بین‌المللی را به فرم 98912... تبدیل می‌کند.
export function normalizePhone(raw) {
  let p = String(raw || '').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('0')) p = '98' + p.slice(1);
  if (p.length === 10 && p.startsWith('9')) p = '98' + p;
  return p;
}

// متن قابل نمایش یک پیام؛ null یعنی پیام سیستمی که نباید نشان داده شود.
export function messageText(message) {
  const m = normalizeMessageContent(message);
  if (!m) return null;
  const t = getContentType(m);
  switch (t) {
    case 'conversation': return m.conversation;
    case 'extendedTextMessage': return m.extendedTextMessage.text;
    case 'imageMessage': return '🖼 عکس' + (m.imageMessage.caption ? ': ' + m.imageMessage.caption : '');
    case 'videoMessage': return '🎬 ویدیو' + (m.videoMessage.caption ? ': ' + m.videoMessage.caption : '');
    case 'audioMessage': return m.audioMessage.ptt ? '🎤 پیام صوتی' : '🎵 صدا';
    case 'documentMessage': return '📎 فایل: ' + (m.documentMessage.fileName || '');
    case 'documentWithCaptionMessage': return '📎 فایل';
    case 'stickerMessage': return '🏷 استیکر';
    case 'contactMessage': return '👤 مخاطب: ' + (m.contactMessage.displayName || '');
    case 'locationMessage': return '📍 موقعیت مکانی';
    case 'pollCreationMessage': case 'pollCreationMessageV3': return '📊 نظرسنجی';
    case 'protocolMessage': case 'reactionMessage': case 'senderKeyDistributionMessage':
    case 'messageContextInfo': case 'pollUpdateMessage': case undefined: return null;
    default: return `[${t}]`;
  }
}

const tsOf = (m) => Number(m.messageTimestamp?.toNumber?.() ?? m.messageTimestamp ?? 0) * 1000 || Date.now();

export function createWhatsApp({ dataDir, addMessage, upsertChat, setStatus, store, keyOf, broadcast, publicChat, log }) {
  const authDir = path.join(dataDir, 'wa-auth');
  const logger = pino({ level: process.env.PAYAMYAR_DEBUG ? 'info' : 'silent' });
  const groupNames = new Map();
  let sock = null, registered = false, ready = false, retry = 2000, stopped = false, timer = null;

  async function groupName(jid) {
    if (groupNames.has(jid)) return groupNames.get(jid);
    try { const md = await sock.groupMetadata(jid); groupNames.set(jid, md.subject); return md.subject; } catch { return undefined; }
  }

  async function ingest(m, { live }) {
    const jid = m.key?.remoteJid;
    if (!jid || isJidBroadcast(jid) || isJidNewsletter(jid) || jid === 'status@broadcast') return;
    const text = messageText(m.message);
    if (text == null) return;
    const out = !!m.key.fromMe;
    const group = isJidGroup(jid);
    const phoneJid = m.key.remoteJidAlt?.endsWith('@s.whatsapp.net') ? m.key.remoteJidAlt : jid.endsWith('@s.whatsapp.net') ? jid : '';
    let chatName;
    if (group) chatName = await groupName(jid);
    else if (!out && m.pushName) chatName = m.pushName;
    else if (!store.chats[keyOf('whatsapp', jid)] && phoneJid) chatName = '+' + phoneJid.split('@')[0];
    addMessage('whatsapp', jid, {
      id: m.key.id,
      from: m.key.participant || jid,
      fromName: group && !out ? (m.pushName || '') : '',
      text,
      ts: tsOf(m),
      out,
      key: out ? undefined : { remoteJid: jid, id: m.key.id, participant: m.key.participant, fromMe: false },
    }, { unread: live && !out, chatName, sub: phoneJid ? '+' + phoneJid.split('@')[0] : group ? 'گروه' : '', silent: !live });
  }

  async function connect() {
    if (stopped) return;
    setStatus('whatsapp', 'connecting');
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    registered = !!state.creds.registered;
    let version;
    try { ({ version } = await fetchLatestBaileysVersion()); } catch {}
    ready = false;
    sock = makeWASocket({
      auth: state, logger, version,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,           // آنلاین نشان ندهد تا خودتان پیام بفرستید
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (u) => {
      if (u.qr) {
        ready = true;
        if (!registered) setStatus('whatsapp', 'need_pair', 'شماره را در تنظیمات وارد کنید تا کد اتصال بگیرید');
      }
      if (u.connection === 'open') {
        registered = true; retry = 2000;
        setStatus('whatsapp', 'online', sock.user?.id ? '+' + sock.user.id.split(':')[0].split('@')[0] : '');
      }
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        sock = null;
        if (code === DisconnectReason.loggedOut) {
          fs.rmSync(authDir, { recursive: true, force: true });
          registered = false;
          setStatus('whatsapp', 'logged_out', 'از حساب خارج شد؛ دوباره کد اتصال بگیرید');
          timer = setTimeout(connect, 3000);
          return;
        }
        const wait = code === DisconnectReason.restartRequired ? 500 : retry;
        setStatus('whatsapp', 'reconnecting', `قطع شد (کد ${code ?? '?'})؛ اتصال دوباره تا ${Math.round(wait / 1000)} ثانیه دیگر`);
        timer = setTimeout(connect, wait);
        retry = Math.min(retry * 2, 60000);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      for (const m of messages) await ingest(m, { live: type === 'notify' }).catch((e) => log('[whatsapp] پیام پردازش نشد:', e.message));
    });

    // تاریخچه‌ی کوتاهی که واتس‌اپ بعد از اتصال اول می‌فرستد
    sock.ev.on('messaging-history.set', async ({ chats = [], contacts = [], messages = [] }) => {
      for (const c of contacts) if (c.id && (c.name || c.notify)) upsertChat('whatsapp', c.id, { name: c.name || c.notify });
      for (const c of chats) if (c.id && c.name) upsertChat('whatsapp', c.id, { name: c.name });
      for (const m of messages.slice(-2000)) await ingest(m, { live: false }).catch(() => {});
      for (const c of chats) {
        const k = keyOf('whatsapp', c.id);
        if (store.chats[k] && c.unreadCount > 0) store.chats[k].unread = c.unreadCount;
      }
      broadcast({ type: 'reload' });
    });
    sock.ev.on('contacts.upsert', (list) => {
      for (const c of list) {
        const k = keyOf('whatsapp', c.id);
        if (store.chats[k] && (c.name || c.notify)) { store.chats[k].name = c.name || c.notify; broadcast({ type: 'chat', chat: publicChat(store.chats[k]) }); }
      }
    });
    sock.ev.on('groups.update', (list) => { for (const g of list) if (g.subject) { groupNames.set(g.id, g.subject); upsertChat('whatsapp', g.id, { name: g.subject }); } });
  }

  function requireOnline() {
    if (!sock || status() !== 'online') throw new Error('واتس‌اپ وصل نیست');
  }
  const status = () => (registered && sock?.user ? 'online' : 'offline');

  return {
    start: () => connect().catch((e) => { setStatus('whatsapp', 'error', e.message); timer = setTimeout(connect, 10000); }),
    stop() { stopped = true; clearTimeout(timer); sock?.end?.(undefined); },

    async pair(phone) {
      const p = normalizePhone(phone);
      if (p.length < 10) throw new Error('شماره نامعتبر است');
      if (registered) throw new Error('واتس‌اپ از قبل وصل است');
      for (let i = 0; i < 40 && !(sock && ready); i++) await new Promise((r) => setTimeout(r, 500));
      if (!sock) throw new Error('هنوز به سرور واتس‌اپ وصل نشده؛ چند ثانیه بعد دوباره بزنید');
      const code = await sock.requestPairingCode(p);
      return code?.match(/.{1,4}/g)?.join('-') || code;
    },

    async logout() {
      try { await sock?.logout(); } catch {}
      fs.rmSync(authDir, { recursive: true, force: true });
    },

    // chat: شناسه‌ی چت موجود؛ to: شماره‌ی تلفن برای چت تازه
    async send(chat, text, to) {
      requireOnline();
      let jid = chat;
      if (to) {
        const p = normalizePhone(to);
        const [res] = await sock.onWhatsApp(p);
        if (!res?.exists) throw new Error('این شماره واتس‌اپ ندارد');
        jid = res.jid;
      }
      if (!jid) throw new Error('گیرنده مشخص نیست');
      const sent = await sock.sendMessage(jid, { text });
      addMessage('whatsapp', jid, { id: sent?.key?.id, text, out: true, ts: Date.now() }, to ? { chatName: '+' + normalizePhone(to), sub: '+' + normalizePhone(to) } : {});
      return { chat: jid };
    },

    async markRead(chat) {
      requireOnline();
      const keys = (store.messages[keyOf('whatsapp', chat)] || []).filter((m) => !m.out && !m.seen && m.key).map((m) => m.key);
      if (keys.length) await sock.readMessages(keys);
    },
  };
}
