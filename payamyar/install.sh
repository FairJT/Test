#!/usr/bin/env bash
# نصب پیام‌یار روی Termux. اجرا: bash install.sh
set -e
cd "$(dirname "$0")"

echo "==> نصب بسته‌های Termux (چند دقیقه طول می‌کشد)"
yes | pkg update || true
pkg install -y nodejs python clang make binutils libffi openssl termux-api

echo "==> نصب کتابخانه‌ی واتس‌اپ (Baileys)"
npm install --omit=dev --no-audit --no-fund

echo "==> نصب کتابخانه‌ی روبیکا (rubpy)"
python -m venv .venv
# نسخه‌ی پایتونیِ خالص این بسته‌ها، تا روی گوشی کامپایل لازم نباشد
export AIOHTTP_NO_EXTENSIONS=1 MULTIDICT_NO_EXTENSIONS=1 YARL_NO_EXTENSIONS=1 FROZENLIST_NO_EXTENSIONS=1 PROPCACHE_NO_EXTENSIONS=1
.venv/bin/pip install --upgrade pip
.venv/bin/pip install "rubpy==7.3.5"

chmod +x start.sh login-rubika.sh
echo
echo "✓ نصب تمام شد."
echo "  ۱) ورود به روبیکا (یک بار):  ./login-rubika.sh"
echo "  ۲) اجرای برنامه:             ./start.sh"
echo "  بعد در مرورگر گوشی باز کنید:  http://127.0.0.1:8080"
