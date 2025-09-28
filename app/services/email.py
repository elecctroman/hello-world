from __future__ import annotations

from flask import current_app

from .. import db
from ..models import EmailLog


def send_email(recipient: str, subject: str, body: str) -> None:
    """Persist an email log entry.

    In a production deployment this helper can be swapped with a real mail
    provider. The log allows developers to inspect outbound communication
    during development and testing.
    """

    entry = EmailLog(recipient=recipient, subject=subject, body=body)
    db.session.add(entry)
    db.session.commit()

    current_app.logger.info("Queued email for %s with subject '%s'", recipient, subject)
