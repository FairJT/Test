#!/usr/bin/env bash
# اجرای داشبورد قیمت. برای بستن: Ctrl+C
cd "$(dirname "$0")"
command -v termux-wake-lock >/dev/null && termux-wake-lock   # اندروید برنامه را در پس‌زمینه نکشد
export PYTHON="$PWD/.venv/bin/python"
PORT="${PAYAMYAR_PORT:-8080}"
echo "داشبورد قیمت: http://127.0.0.1:$PORT  (برای بستن Ctrl+C)"
( sleep 3; command -v termux-open-url >/dev/null && termux-open-url "http://127.0.0.1:$PORT" ) &
# اگر برنامه به هر دلیلی از کار افتاد، دوباره اجرا می‌شود؛ Ctrl+C آن را می‌بندد.
until node server.js; do
  echo "برنامه متوقف شد؛ ۵ ثانیه دیگر دوباره اجرا می‌شود..."
  sleep 5
done
command -v termux-wake-unlock >/dev/null && termux-wake-unlock
