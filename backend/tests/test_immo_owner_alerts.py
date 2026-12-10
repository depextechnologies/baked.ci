"""Unit tests for bIMMO owner SMS alerts (no network)."""
import asyncio
from types import SimpleNamespace

from modules.immo import owner_alerts


def test_text_assigned_and_listed():
    a = owner_alerts.owner_alert_text("assigned", "PRO-ABC123", "Agence Ivoire")
    assert "PRO-ABC123" in a and "Agence Ivoire" in a and "/profile/property-requests" in a
    assert "une agence vérifiée" in owner_alerts.owner_alert_text("assigned", "PRO-1")
    assert "en ligne" in owner_alerts.owner_alert_text("listed", "PRO-1")


def test_alert_sends_e164(monkeypatch):
    sent = []

    async def fake(to, body, tag=None):
        sent.append((to, body, tag))
        return {"delivered": True}
    monkeypatch.setattr(owner_alerts, "send_sms", fake)

    async def run():
        owner_alerts.alert_owner(SimpleNamespace(phone="07 00 11 22 33", reference="PRO-X"), "listed")
        owner_alerts.alert_owner(SimpleNamespace(phone=None, reference="PRO-Y"), "listed")
        await asyncio.sleep(0)
        await asyncio.sleep(0)
    asyncio.run(run())
    assert sent == [("+2250700112233", owner_alerts.owner_alert_text("listed", "PRO-X"), "immo.owner_lead.listed")]


def test_e164():
    assert owner_alerts.owner_e164("+225 07 00 11 22 33") == "+2250700112233"
    assert owner_alerts.owner_e164("225 0700112233") == "+2250700112233"
    assert owner_alerts.owner_e164("0700112233") == "+2250700112233"
