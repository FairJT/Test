#!/usr/bin/env bash
# ورود یک‌باره به روبیکا با شماره و کد پیامکی
cd "$(dirname "$0")"
exec .venv/bin/python rubika_bridge.py login
