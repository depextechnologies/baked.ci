"""SMS alerts to property owners when their bIMMO request moves forward."""
from __future__ import annotations
import asyncio
import os
from typing import Optional

from core.models import ImmoOwnerLead
from core.providers.sms_provider import send_sms

_tasks: set = set()


def owner_alert_text(event: str, reference: str, partner_name: Optional[str] = None) -> str:
    link = f"{os.environ.get('PUBLIC_WEB_ORIGIN') or 'https://baked.ci'}/profile/property-requests"
    if event == "assigned":
        who = partner_name or "une agence vérifiée"
        return (f"BAKED bIMMO : votre demande {reference} a été confiée à {who}. "
                f"Ils vont vous contacter très bientôt. Suivi : {link}")
    return f"BAKED bIMMO : bonne nouvelle ! Votre bien {reference} est maintenant en ligne sur bIMMO. Suivi : {link}"


def owner_e164(phone: str) -> str:
    # Ivorian numbers keep their leading 0 (+225 07…), so no trunk-prefix stripping.
    digits = "".join(ch for ch in phone if ch.isdigit())
    if phone.strip().startswith("+") or (digits.startswith("225") and len(digits) == 13):
        return f"+{digits}"
    return f"+225{digits}"


def alert_owner(lead: ImmoOwnerLead, event: str, partner_name: Optional[str] = None) -> None:
    if not lead.phone:
        return
    body = owner_alert_text(event, lead.reference, partner_name)
    t = asyncio.create_task(send_sms(owner_e164(lead.phone), body, tag=f"immo.owner_lead.{event}"))
    _tasks.add(t)
    t.add_done_callback(_tasks.discard)
