import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Loader2, MapPin, MessageCircle, Phone } from "lucide-react";

import { IMMO, immoApi, img, useT, waLink } from "./immo";
import { PropertyCard, SampleBadge } from "./PropertyCard";

const Logo = ({ a, size = 56 }) => (
  <div className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl text-xl font-bold text-white" style={{ background: IMMO, width: size, height: size }}>
    {a.logo ? <img src={img(a.logo)} alt="" className="h-full w-full object-cover" /> : (a.display_name || "?")[0]}
  </div>
);

export function ImmoAgencies() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  useEffect(() => { immoApi.agencies().then(setRows).catch(() => setRows([])); }, []);
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-6 sm:px-6" data-testid="immo-agencies">
      <Link to="/immo" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="immo-agencies-back"><ArrowLeft size={15} />bIMMO</Link>
      <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">{t("Agences & courtiers", "Agencies & brokers")}</h1>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {!rows ? <Loader2 className="animate-spin" /> : rows.map((a) => (
          <Link key={a.slug} to={`/immo/agency/${a.slug}`} className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-[#A659FF]" data-testid={`immo-agency-card-${a.slug}`}>
            <Logo a={a} />
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-semibold leading-snug"><span className="line-clamp-2">{a.display_name}</span>{a.is_verified ? <BadgeCheck size={15} color={IMMO} /> : null}</div>
              <div className="text-xs text-muted-foreground">{a.kind === "broker" ? t("Courtier", "Broker") : t("Agence", "Agency")} · {t(`${a.active_listings} annonce(s)`, `${a.active_listings} listing(s)`)}</div>
              {a.is_sample ? <SampleBadge className="mt-1 inline-block" /> : null}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function ImmoAgency() {
  const { slug } = useParams();
  const { fr, t } = useT();
  const [a, setA] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { setA(null); immoApi.agency(slug).then(setA).catch(() => setMissing(true)); }, [slug]);
  if (missing) return <div className="py-24 text-center text-xl font-bold" data-testid="immo-agency-missing">{t("Agence introuvable", "Agency not found")}</div>;
  if (!a) return <div className="flex justify-center py-32"><Loader2 className="animate-spin" /></div>;
  const bio = fr ? a.bio_fr : a.bio_en || a.bio_fr;
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-6 sm:px-6" data-testid="immo-agency">
      <Link to="/immo/agencies" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="immo-agency-back"><ArrowLeft size={15} />{t("Agences", "Agencies")}</Link>
      <div className="mt-4 flex flex-col gap-6 rounded-3xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
        <Logo a={a} size={84} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-3xl font-extrabold" data-testid="immo-agency-name">{a.display_name}</h1>{a.is_verified ? <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `${IMMO}1F`, color: IMMO }}><BadgeCheck size={13} />{t("Vérifié par BAKED", "Verified by BAKED")}</span> : null}{a.is_sample ? <SampleBadge /> : null}</div>
          <div className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={13} />{a.kind === "broker" ? t("Courtier", "Broker") : t("Agence", "Agency")}{a.address_text ? ` · ${a.address_text}` : ""}</div>
          {bio ? <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{bio}</p> : null}
        </div>
        <div className="flex gap-2">
          {a.phone ? <a href={`tel:${a.phone}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold" data-testid="immo-agency-call"><Phone size={15} />{t("Appeler", "Call")}</a> : null}
          {a.whatsapp || a.phone ? <a href={waLink(a.whatsapp || a.phone, t("Bonjour, je vous contacte depuis bIMMO.", "Hello, I found you on bIMMO."))} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-semibold text-white" data-testid="immo-agency-whatsapp"><MessageCircle size={15} />WhatsApp</a> : null}
        </div>
      </div>
      <h2 className="mb-4 mt-10 text-xl font-bold">{t(`Annonces (${a.properties.length})`, `Listings (${a.properties.length})`)}</h2>
      {a.properties.length ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="immo-agency-listings">{a.properties.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
        : <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="immo-agency-empty">{t("Aucune annonce en ligne pour le moment.", "No live listings yet.")}</div>}
    </div>
  );
}
