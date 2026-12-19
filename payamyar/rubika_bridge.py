#!/usr/bin/env python3
"""پل روبیکا برای پیام‌یار.

  python rubika_bridge.py login   ← یک بار: ورود با شماره و کد پیامکی
  python rubika_bridge.py run     ← server.js خودش اجرا می‌کند

در حالت run، رویدادها را به صورت یک JSON در هر خط روی stdout می‌نویسد و
دستورها (send / seen / history) را از stdin می‌خواند.
"""
import argparse
import asyncio
import builtins
import json
import os
import re
import sys
import time

GUID_RE = re.compile(r"^[a-z]0[A-Za-z0-9]{20,}$")
OUT = sys.stdout
sys.stdout = sys.stderr  # هر print دیگری (از کتابخانه) به stderr برود تا پروتکل خراب نشود


def emit(**ev):
    OUT.write(json.dumps(ev, ensure_ascii=False) + "\n")
    OUT.flush()


def raw(obj):
    """Update در rubpy را به dict ساده تبدیل می‌کند."""
    if obj is None:
        return {}
    if isinstance(obj, dict):
        return obj
    return getattr(obj, "original_update", None) or {}


def chat_name(abs_obj):
    abs_obj = abs_obj or {}
    name = abs_obj.get("title") or " ".join(
        x for x in (abs_obj.get("first_name"), abs_obj.get("last_name")) if x
    )
    return name or abs_obj.get("username") or ""


def message_text(msg):
    msg = msg or {}
    text = msg.get("text")
    kind = msg.get("type")
    if kind == "Text" or (text and kind not in ("FileInline", "FileInlineCaption")):
        return text or ""
    labels = {
        "FileInline": "📎 فایل",
        "FileInlineCaption": "📎 فایل",
        "Sticker": "🏷 استیکر",
        "Location": "📍 موقعیت مکانی",
        "ContactMessage": "👤 مخاطب",
        "Poll": "📊 نظرسنجی",
        "Event": None,
        "Other": None,
    }
    file_type = (msg.get("file_inline") or {}).get("type")
    if file_type:
        file_labels = {"Image": "🖼 عکس", "Video": "🎬 ویدیو", "Voice": "🎤 پیام صوتی",
                       "Music": "🎵 صدا", "Gif": "🎞 گیف", "File": "📎 فایل"}
        label = file_labels.get(file_type, "📎 فایل")
        return label + (": " + text if text else "")
    label = labels.get(kind, f"[{kind}]" if kind else None)
    return label


def to_ms(t):
    try:
        t = float(t)
    except (TypeError, ValueError):
        return int(time.time() * 1000)
    return int(t * 1000) if t < 1e11 else int(t)


class Bridge:
    def __init__(self, client):
        self.client = client
        self.names = {}  # guid -> name
        self.my_guid = None
        self.last_mid = {}  # guid -> آخرین message_id، برای گرفتن تاریخچه
        self.authors = {}   # guid فرستنده -> نام
        self._refreshing = None

    async def refresh_chats(self):
        res = raw(await self.client.get_chats())
        for c in res.get("chats", []):
            guid = c.get("object_guid")
            if not guid:
                continue
            abs_obj = c.get("abs_object") or {}
            name = chat_name(abs_obj)
            self.names[guid] = name or guid
            last = c.get("last_message") or {}
            if last.get("message_id"):
                self.last_mid[guid] = str(last["message_id"])
            kind = abs_obj.get("type") or c.get("type") or ""
            emit(type="chat", chat={
                "id": guid,
                "name": self.names[guid],
                "sub": {"User": "", "Group": "گروه", "Channel": "کانال", "Bot": "ربات"}.get(kind, ""),
                "unread": int(c.get("count_unseen") or 0),
                "lastTs": to_ms(c.get("time") or last.get("time")),
                "lastText": message_text(last) or "",
            })

    async def name_of(self, guid):
        if guid not in self.names:
            if self._refreshing is None:
                self._refreshing = asyncio.ensure_future(self.refresh_chats())
            try:
                await asyncio.wait_for(asyncio.shield(self._refreshing), 15)
            except Exception:
                pass
            finally:
                if self._refreshing is not None and self._refreshing.done():
                    self._refreshing = None
        return self.names.get(guid)

    async def author_name(self, guid):
        """نام فرستنده‌ی پیام در گروه (فروشنده)، با حافظه‌ی موقت."""
        if not guid or not guid.startswith("u0"):
            return ""
        if guid in self.authors:
            return self.authors[guid]
        name = self.names.get(guid, "")
        if not name:
            try:
                res = raw(await self.client.get_info(guid))
                name = chat_name(res.get("user") or {})
            except Exception:
                name = ""
        self.authors[guid] = name
        return name

    def message_event(self, guid, msg, *, unread=False, history=False, name=None):
        text = message_text(msg)
        if text is None:
            return
        author = msg.get("author_object_guid") or ""
        if msg.get("message_id") and not history:
            self.last_mid[guid] = str(msg["message_id"])
        emit(type="message", chat=guid, chatName=name, unread=unread, history=history, message={
            "id": str(msg.get("message_id")),
            "from": author,
            "fromName": (self.authors.get(author) or self.names.get(author, "")) if author != guid else "",
            "text": text,
            "ts": to_ms(msg.get("time")),
            "out": bool(self.my_guid and author == self.my_guid),
        })

    async def on_update(self, update):
        u = raw(update)
        if u.get("action") not in (None, "New"):
            return
        msg = u.get("message") or {}
        guid = u.get("object_guid") or u.get("group_guid") or u.get("channel_guid")
        if not guid or not msg:
            return
        name = await self.name_of(guid)
        author = msg.get("author_object_guid") or ""
        out = bool(self.my_guid and author == self.my_guid)
        if author and author != guid:
            await self.author_name(author)
        self.message_event(guid, msg, unread=not out, name=name)

    async def handle(self, cmd):
        c = cmd.get("cmd")
        if c == "send":
            guid = cmd.get("chat")
            to = (cmd.get("to") or "").strip()
            if to:
                if not GUID_RE.match(to):  # نام کاربری مثل @ali یا ali
                    res = raw(await self.client.get_object_by_username(to.lstrip("@")))
                    obj = res.get("user") or res.get("channel") or res.get("group") or {}
                    guid = obj.get("user_guid") or obj.get("channel_guid") or obj.get("group_guid")
                    if not guid:
                        raise ValueError("این نام کاربری پیدا نشد")
                    self.names[guid] = chat_name(obj) or to
                else:
                    guid = to
            if not guid:
                raise ValueError("گیرنده مشخص نیست")
            res = raw(await self.client.send_message(guid, cmd["text"]))
            mid = (res.get("message_update") or {}).get("message_id") or (res.get("message") or {}).get("message_id")
            return {"chat": guid, "id": str(mid or int(time.time() * 1000)), "chatName": self.names.get(guid)}
        if c == "seen":
            await self.client.seen_chats({cmd["chat"]: str(cmd["mid"])})
            return {}
        if c == "history":
            guid = cmd["chat"]
            mid = self.last_mid.get(guid)
            if not mid:
                return {"count": 0}
            res = raw(await self.client.get_messages_interval(guid, mid))
            for a in {m.get("author_object_guid") for m in res.get("messages", [])} - {guid, None, ""}:
                await self.author_name(a)
            for m in res.get("messages", []):
                self.message_event(guid, m, history=True)
            return {"count": len(res.get("messages", []))}
        raise ValueError(f"دستور نامعلوم: {c}")

    async def stdin_loop(self):
        loop = asyncio.get_running_loop()
        while True:
            line = await loop.run_in_executor(None, sys.stdin.readline)
            if not line:  # server.js بسته شد
                os._exit(0)
            try:
                cmd = json.loads(line)
            except ValueError:
                continue
            asyncio.ensure_future(self.run_cmd(cmd))

    async def run_cmd(self, cmd):
        try:
            data = await self.handle(cmd)
            emit(type="result", req=cmd.get("req"), ok=True, data=data or {})
        except Exception as e:  # خطا را به پنل برگردان
            emit(type="result", req=cmd.get("req"), ok=False, error=str(e) or type(e).__name__)


class NeedLogin(Exception):
    pass


NET_HINT = (
    "به سرور روبیکا (getdcmess.iranlms.ir) وصل نشد (زمان انتظار تمام شد). "
    "اینترنت گوشی را بررسی کنید؛ اگر VPN روشن است یک بار خاموشش کنید و دوباره امتحان کنید. "
    "برای آزمایش در Termux بزنید: curl -sI https://getdcmess.iranlms.ir/"
)


def is_network_error(e):
    import rubpy.exceptions as rex
    return isinstance(e, (rex.NetworkError, OSError, asyncio.TimeoutError)) or "Data Centers" in str(e)


def _no_input(*_a, **_k):
    raise NeedLogin()


async def run(data):
    from rubpy import Client

    # در حالت run نباید چیزی از ترمینال بپرسد؛ اگر نشست منقضی شده بود، فقط خبر بدهد.
    builtins.input = _no_input
    client = Client(name=os.path.join(data, "rubika"), timeout=60)
    bridge = Bridge(client)
    try:
        await client.start()
    except NeedLogin:
        try:
            os.remove(os.path.join(data, "rubika.rp"))
        except OSError:
            pass
        emit(type="status", status="need_login", detail="نشست منقضی شده؛ در Termux بزنید: ./login-rubika.sh")
        return 3
    bridge.my_guid = getattr(client, "guid", None)
    client.add_handler(bridge.on_update, _message_handler())
    await bridge.refresh_chats()
    emit(type="status", status="online", detail="")
    asyncio.ensure_future(bridge.stdin_loop())
    await client.get_updates()  # تا وقتی وصل است ادامه دارد
    return 1


def _message_handler():
    from rubpy import handlers
    return handlers.MessageUpdates()


async def login(data):
    from rubpy import Client

    print("ورود به روبیکا. شماره را مثل 0912xxxxxxx وارد کنید و کد پیامک را بزنید.")
    # اول در فایل موقت وارد می‌شود تا پیام‌یارِ در حال اجرا نیمه‌کاره آن را برندارد
    tmp = os.path.join(data, "rubika_login")
    for f in (tmp + ".rp", tmp + ".rp-journal"):
        if os.path.exists(f):
            os.remove(f)
    client = Client(name=tmp, timeout=60)
    await client.start()
    me = raw(await client.get_me())
    user = me.get("user") or {}
    await client.disconnect()
    conn = getattr(client.session, "_connection", None)
    if conn is not None:
        conn.close()
    os.replace(tmp + ".rp", os.path.join(data, "rubika.rp"))
    print("✓ وارد شدید:", chat_name(user) or user.get("user_guid", ""))
    print("اگر پیام‌یار در حال اجراست، تا چند ثانیه‌ی دیگر خودش روبیکا را وصل می‌کند؛ وگرنه بزنید: ./start.sh")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("mode", choices=["run", "login"])
    p.add_argument("--data", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))
    a = p.parse_args()
    os.makedirs(a.data, exist_ok=True)
    if a.mode == "login":
        sys.stdout = OUT  # در ورود، خروجی برای خود کاربر است
        try:
            asyncio.run(login(a.data))
        except KeyboardInterrupt:
            pass
        except Exception as e:
            print("\n✗ " + (NET_HINT if is_network_error(e) else f"ورود انجام نشد: {e or type(e).__name__}"))
            sys.exit(1)
        return
    try:
        code = asyncio.run(run(a.data))
    except KeyboardInterrupt:
        code = 0
    except Exception as e:
        emit(type="status", status="error", detail=NET_HINT if is_network_error(e) else (str(e) or type(e).__name__))
        code = 1
    sys.exit(code)


if __name__ == "__main__":
    main()
