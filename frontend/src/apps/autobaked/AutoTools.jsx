import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Calculator, Handshake, Repeat, X } from "lucide-react";

import { AUTO, autoApi, fcfa, img, km, label, priceLabel, useCompare, useT } from "./auto";

export function AutoCompare() {
  const { fr, t } = useT();
  const cmp = useCompare();
  const [rows, setRows] = useState(null);
  const key = cmp.ids.join(",");
  useEffect(() => { if (!key) { setRows([]); return; } autoApi.compare(key.split(",")).then((r) => setRows(key.split(",").map((s) => r.find((v) => v.slug === s)).filter(Boolean))).catch(() => setRows([])); }, [key]);
  const none = "—";
  const lines = [
    [t("Prix", "Price"), (v) => priceLabel(v, t)], [t("Année", "Year"), (v) => v.year_manufactured], [t("Kilométrage", "Mileage"), (v) => km(v.mileage_km)],
    [t("État", "Condition"), (v) => label(fr, "condition", v.condition)], [t("Carburant", "Fuel"), (v) => label(fr, "fuel_type", v.fuel_type)],
    [t("Boîte", "Transmission"), (v) => label(fr, "transmission", v.transmission)], [t("Moteur", "Engine"), (v) => (v.engine_cc ? `${v.engine_cc} cc` : null)],
    [t("Puissance", "Power"), (v) => (v.power_hp ? `${v.power_hp} ch` : null)], [t("Places", "Seats"), (v) => v.seats],
    [t("Garantie", "Warranty"), (v) => (v.warranty_months ? `${v.warranty_months} ${t("mois", "months")}` : v.warranty_text)],
    [t("Inspection", "Inspection"), (v) => ({ none: null, declared: t("Déclarée", "Declared"), report: t("Rapport", "Report"), certified: t("Certifiée", "Certified") }[v.inspection_source])],
    [t("Équipements", "Features"), (v) => (v.features.length ? `${v.features.length}` : null)], [t("Vendeur", "Seller"), (v) => v.partner?.display_name], [t("Commune", "Area"), (v) => v.location],
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6" data-testid="auto-compare">
      <h1 className="text-3xl font-extrabold">{t("Comparer les véhicules", "Compare vehicles")}</h1>
      {rows && !rows.length ? <div className="mt-8 rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="auto-compare-empty">{t("Ajoutez jusqu'à 4 véhicules avec le bouton Comparer.", "Add up to 4 vehicles with the Compare button.")} <Link to="/auto/vehicles" className="font-semibold" style={{ color: AUTO }}>{t("Voir les véhicules", "Browse vehicles")}</Link></div> : null}
      {rows?.length ? <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[640px] text-sm" data-testid="auto-compare-table">
        <thead><tr><th className="w-40" />{rows.map((v) => (
          <th key={v.slug} className="p-2 text-left align-top font-normal"><div className="relative">
            <button onClick={() => cmp.toggle(v.slug)} className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white" data-testid={`auto-compare-remove-${v.reference}`}><X size={14} /></button>
            <img src={img(v.images[0], 400)} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" /></div>
            <Link to={`/auto/vehicles/${v.slug}`} className="mt-2 block font-semibold">{v.title}</Link></th>))}</tr></thead>
        <tbody>{lines.map(([l, f]) => {
          const vals = rows.map((v) => f(v) ?? none);
          const diff = new Set(vals.map(String)).size > 1;
          return <tr key={l} className="border-t border-border"><td className="py-3 pr-3 text-muted-foreground">{l}</td>{vals.map((x, i) => <td key={i} className={`p-3 ${diff ? "font-semibold" : ""}`}>{x}</td>)}</tr>;
        })}</tbody></table>
        {rows.length < 4 ? <Link to="/auto/vehicles" className="mt-4 inline-block text-sm font-semibold" style={{ color: AUTO }} data-testid="auto-compare-add">+ {t("Ajouter un véhicule", "Add a vehicle")}</Link> : null}</div> : null}
    </div>
  );
}

export function emi(price, down, rate, months) {
  const principal = Math.max(0, price - down);
  const r = rate / 100 / 12;
  const monthly = !months ? 0 : r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
  const total = monthly * months;
  return { principal, monthly, interest: total - principal, total, cost: total + down };
}

export function AutoFinance() {
  const { t } = useT();
  const [sp] = useSearchParams();
  const [f, setF] = useState({ price: Number(sp.get("price")) || 15_000_000, down: 3_000_000, rate: 9, months: 48 });
  const bad = f.price <= 0 || f.down < 0 || f.down > f.price || f.rate < 0 || f.rate > 60 || f.months < 1 || f.months > 120;
  const r = useMemo(() => emi(f.price, f.down, f.rate, f.months), [f]);
  const In = ({ k, l, step = 1 }) => (
    <label className="block space-y-1"><span className="text-sm font-medium">{l}</span>
      <input type="number" step={step} value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} className="h-11 w-full rounded-xl border border-border bg-background px-4" data-testid={`auto-emi-${k}`} /></label>);
  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6" data-testid="auto-finance">
      <div className="flex items-center gap-3"><Calculator size={28} style={{ color: AUTO }} /><h1 className="text-3xl font-extrabold">{t("Calculateur de mensualités", "Monthly payment calculator")}</h1></div>
      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <div className="space-y-4">
          {In({ k: "price", l: t("Prix du véhicule (FCFA)", "Vehicle price (FCFA)"), step: 100000 })}
          {In({ k: "down", l: t("Apport (FCFA)", "Down payment (FCFA)"), step: 100000 })}
          {In({ k: "rate", l: t("Taux d'intérêt annuel (%)", "Annual interest rate (%)"), step: 0.1 })}
          {In({ k: "months", l: t("Durée (mois)", "Duration (months)") })}
        </div>
        <div className="rounded-2xl border border-border p-6" data-testid="auto-emi-result">
          {bad ? <p className="text-sm text-red-500" data-testid="auto-emi-error">{t("Vérifiez les valeurs : l'apport ne peut pas dépasser le prix, durée 1 à 120 mois.", "Check the values: down payment cannot exceed the price, duration 1 to 120 months.")}</p> : <>
            <div className="text-sm text-muted-foreground">{t("Mensualité estimée", "Estimated monthly payment")}</div>
            <div className="mt-1 text-4xl font-extrabold" style={{ color: AUTO }} data-testid="auto-emi-monthly">{fcfa(r.monthly)}</div>
            <div className="mt-6 space-y-2 text-sm">{[[t("Montant emprunté", "Loan principal"), r.principal, "principal"], [t("Intérêts estimés", "Estimated interest"), r.interest, "interest"],
              [t("Total remboursé", "Total repayment"), r.total, "total"], [t("Coût total avec apport", "Total cost incl. down payment"), r.cost, "cost"]].map(([l, v, id]) => (
              <div key={l} className="flex justify-between border-b border-border pb-2"><span className="text-muted-foreground">{l}</span><span className="font-semibold" data-testid={`auto-emi-${id}`}>{fcfa(v)}</span></div>))}</div></>}
        </div>
      </div>
      <p className="mt-6 rounded-xl bg-muted p-4 text-xs text-muted-foreground" data-testid="auto-emi-disclaimer">{t("Estimation indicative uniquement. Ce calcul ne constitue ni une offre de prêt, ni une approbation de financement, ni un taux garanti. BAKED ne propose pas de crédit : le financement se fait directement avec le vendeur ou votre banque.", "Indicative estimate only. This is not a loan offer, a financing approval or a guaranteed rate. BAKED does not provide loans: financing is arranged directly with the seller or your bank.")}</p>
    </div>
  );
}

export function AutoSoon({ kind }) {
  const { t } = useT();
  const sell = kind === "sell";
  const I = sell ? Handshake : Repeat;
  return (
    <div className="mx-auto max-w-xl px-6 py-20 text-center" data-testid={`auto-${kind}-soon`}>
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-white" style={{ background: AUTO }}><I size={28} /></span>
      <h1 className="mt-6 text-3xl font-extrabold">{sell ? t("Vendre mon véhicule", "Sell my vehicle") : t("Reprise de véhicule", "Trade in your vehicle")}</h1>
      <p className="mt-3 text-muted-foreground">{t("Ce formulaire arrive très bientôt. En attendant, contactez directement un professionnel vérifié.", "This form is arriving very soon. Meanwhile, contact a verified professional directly.")}</p>
      <Link to="/auto/dealers" className="mt-8 inline-block rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: AUTO }} data-testid={`auto-${kind}-dealers`}>{t("Voir les professionnels", "See professionals")}</Link>
      <p className="mt-10 text-sm text-muted-foreground">{t("Vous êtes concessionnaire ou courtier ?", "Are you a dealership or broker?")} <Link to="/auto/partner/register" className="font-semibold" style={{ color: AUTO }} data-testid={`auto-${kind}-become-partner`}>{t("Devenir partenaire bAUTO", "Become a bAUTO partner")}</Link></p>
    </div>
  );
}
