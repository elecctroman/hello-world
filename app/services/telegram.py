from __future__ import annotations

import requests
from flask import current_app

from .. import db
from ..models import TelegramLog


def send_telegram_message(message: str) -> None:
    chat_id = current_app.config.get("TELEGRAM_CHAT_ID")
    token = current_app.config.get("TELEGRAM_BOT_TOKEN")

    log = TelegramLog(chat_id=chat_id or "", message=message)
    db.session.add(log)
    db.session.commit()

    if not chat_id or not token:
        current_app.logger.warning("Telegram credentials missing; message stored for later dispatch.")
        return

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        response = requests.post(url, json={"chat_id": chat_id, "text": message})
        response.raise_for_status()
        log.status = "sent"
        db.session.commit()
        current_app.logger.info("Telegram notification sent: %s", message)
    except requests.RequestException as exc:
        current_app.logger.error("Failed to send telegram message: %s", exc)
