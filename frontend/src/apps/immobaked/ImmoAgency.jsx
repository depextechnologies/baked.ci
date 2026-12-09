import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, CalendarDays, Loader2, Mail, MapPin, MessageCircle, Phone, Star, X } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { IMMO, immoApi, img, pick, track, useT, waLink } from "./immo";
import { PropertyCard, SampleBadge } from "./PropertyCard";

const inp = "h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:border-[#A659FF]";

const Logo = ({ a, size = 56 }) => (
  <div className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl text-xl font-bold text-white" style={{ background: IMMO, width: size, height: size }}>
    {a.logo ? <img src={img(a.logo)} alt="" className="h-full w-full object-cover" /> : (a.display_name || "?")[0]}
  </div>
);

export const Stars = ({ value, count, size = 13 }) => {
  const { t } = useT();
  if (!count) return <span className="text-xs text-muted-foreground" data-testid="immo-rating-none">{t("Pas encore d'avis", "No reviews yet")}</span>;
  return <span className="inline-flex items-center gap-1 text-xs" data-testid="immo-rating"><Star size={size} fill="#FBBF24" color="#FBBF24" /><b>{value}</b><span className="text-muted-foreground">({count})</span></span>;
};

function ContactButtons({ a, onMessage, onVisit, compact }) {
  const { t } = useT();
  const cls = `inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-semibold ${compact ? "px-3" : "px-4"}`;
  return (
    <div className="flex flex-wrap gap-2">
      {a.phone ? <a href={`tel:${a.phone}`} onClick={() => track("call", { agency: a.slug })} className={`${cls} border border-border`} data-testid={`immo-agency-call-${a.slug}`}><Phone size={14} />{t("Appeler", "Call")}</a> : null}
      {a.whatsapp || a.phone ? <a href={waLink(a.whatsapp || a.phone, t("Bonjour, je vous contacte depuis bIMMO.", "Hello, I found you on bIMMO."))} onClick={() => track("whatsapp", { agency: a.slug })} target="_blank" rel="noreferrer" className={`${cls} bg-[#25D366] text-white`} data-testid={`immo-agency-wa-${a.slug}`}><MessageCircle size={14} />WhatsApp</a> : null}
      {a.is_sample ? null : <><button onClick={onMessage} className={`${cls} border border-border`} data-testid={`immo-agency-msg-${a.slug}`}><Mail size={14} />{t("Message", "Message")}</button>
      <button onClick={onVisit} className={`${cls} text-white`} style={{ background: IMMO }} data-testid={`immo-agency-rdv-${a.slug}`}><CalendarDays size={14} />{t("Rendez-vous", "Appointment")}</button></>}
    </div>
  );
}

function ContactModal({ a, visit, onClose }) {
  const { t } = useT();
  const { customer } = useAuth() || {};
  const [f, setF] = useState({ name: customer?.name || "", phone: customer?.phone || "+225", email: customer?.email || "", message: visit ? t("Bonjour, je souhaite prendre rendez-vous pour parler de mon bien.", "Hello, I'd like to book an appointment to discuss my property.") : t("Bonjour, je souhaite des informations.", "Hello, I'd like some information."), preferred_date: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.post(`/immo/agencies/${a.slug}/enquiries`, { ...f, email: f.email || null, wants_visit: visit, preferred_date: visit && f.preferred_date ? f.preferred_date : null, source: "web" }); setSent(true); }
    catch (e2) { const d = e2?.response?.data?.detail; setErr(d?.code === "sample_listing" ? t("Agence d'exemple : les messages ne sont pas envoyés.", "Sample agency: messages are not sent.") : d?.message || t("Vérifiez votre nom, téléphone et message (10 caractères min.).", "Check your name, phone and message (10+ characters).")); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" data-testid="immo-contact-modal">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-3xl bg-background p-6 sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between"><div className="font-bold">{visit ? t("Prendre rendez-vous", "Book an appointment") : t("Envoyer un message", "Send a message")} · {a.display_name}</div><button onClick={onClose} data-testid="immo-contact-close"><X size={18} /></button></div>
        {sent ? <div className="py-6 text-center" data-testid="immo-contact-success"><div className="text-lg font-semibold">{t("Message envoyé", "Message sent")}</div><p className="mt-1 text-sm text-muted-foreground">{t("L'agence vous recontactera rapidement.", "The agency will get back to you soon.")}</p></div> : (
          <form onSubmit={submit} className="space-y-3">
            <input required minLength={2} placeholder={t("Votre nom", "Your name")} className={inp} value={f.name} onChange={set("name")} data-testid="immo-contact-name" />
            <input required placeholder={t("Téléphone", "Phone")} className={inp} value={f.phone} onChange={set("phone")} data-testid="immo-contact-phone" />
            <input type="email" placeholder={t("Email (facultatif)", "Email (optional)")} className={inp} value={f.email} onChange={set("email")} data-testid="immo-contact-email" />
            {visit ? <input type="date" required min={new Date().toISOString().slice(0, 10)} className={inp} value={f.preferred_date} onChange={set("preferred_date")} data-testid="immo-contact-date" /> : null}
            <textarea required minLength={10} rows={3} className={`${inp} h-auto py-3`} value={f.message} onChange={set("message")} data-testid="immo-contact-message" />
            {err ? <p className="text-sm text-red-500" data-testid="immo-contact-error">{err}</p> : null}
            <button type="submit" disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white" style={{ background: IMMO }} data-testid="immo-contact-submit">{busy ? <Loader2 size={15} className="animate-spin" /> : null}{t("Envoyer", "Send")}</button>
          </form>
        )}
      </div>
    </div>
  );
}

function useContact() {
  const [state, setState] = useState(null);
  return { open: (a, visit) => setState({ a, visit }), modal: state ? <ContactModal a={state.a} visit={state.visit} onClose={() => setState(null)} /> : null };
}

export function ImmoAgencies() {
  const { fr, t } = useT();
  const [rows, setRows] = useState(null);
  const [tax, setTax] = useState({ categories: [], locations: [] });
  const [flt, setFlt] = useState({ location: "", category: "", q: "" });
  const contact = useContact();
  useEffect(() => { immoApi.taxonomy().then(setTax).catch(() => {}); }, []);
  useEffect(() => {
    setRows(null);
    const id = setTimeout(() => api.get("/immo/agencies", { params: Object.fromEntries(Object.entries(flt).filter(([, v]) => v)) }).then((r) => setRows(r.data)).catch(() => setRows([])), flt.q ? 300 : 0);
    return () => clearTimeout(id);
  }, [flt]);
  const communes = tax.locations.filter((l) => l.level === "commune");
  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6" data-testid="immo-agencies">
      <Link to="/immo" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="immo-agencies-back"><ArrowLeft size={15} />bIMMO</Link>
      <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">{t("Agences & courtiers", "Agencies & brokers")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("Les biens se négocient et se règlent directement avec le partenaire, hors BAKED.", "Deals and payments happen directly with the partner, outside BAKED.")}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3" data-testid="immo-agencies-filters">
        <input placeholder={t("Rechercher une agence…", "Search an agency…")} className={inp} value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })} data-testid="immo-agencies-q" />
        <select className={inp} value={flt.location} onChange={(e) => setFlt({ ...flt, location: e.target.value })} data-testid="immo-agencies-location"><option value="">{t("Toutes les communes", "All communes")}</option>{communes.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
        <select className={inp} value={flt.category} onChange={(e) => setFlt({ ...flt, category: e.target.value })} data-testid="immo-agencies-category"><option value="">{t("Toutes spécialités", "All specialities")}</option>{tax.categories.map((c) => <option key={c.slug} value={c.slug}>{pick(fr, c, "name")}</option>)}</select>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground md:col-span-2" data-testid="immo-agencies-empty">{t("Aucune agence ne correspond.", "No agency matches.")}</div> : rows.map((a) => (
          <div key={a.slug} className="rounded-3xl border border-border bg-card p-5" data-testid={`immo-agency-card-${a.slug}`}>
            <Link to={`/immo/agency/${a.slug}`} className="flex items-center gap-4">
              <Logo a={a} />
              <div className="min-w-0">
                <div className="flex items-center gap-1 font-semibold leading-snug"><span className="line-clamp-2">{a.display_name}</span>{a.is_verified ? <BadgeCheck size={15} color={IMMO} className="shrink-0" /> : null}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{a.kind === "broker" ? t("Courtier", "Broker") : t("Agence", "Agency")} · {t(`${a.active_listings} annonce(s)`, `${a.active_listings} listing(s)`)} · <Stars value={a.rating} count={a.review_count} /></div>
                {a.service_areas?.length ? <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin size={11} />{a.service_areas.map((s) => s.name).join(", ")}</div> : null}
                {a.is_sample ? <SampleBadge className="mt-1 inline-block" /> : null}
              </div>
            </Link>
            <div className="mt-4"><ContactButtons a={a} compact onMessage={() => contact.open(a, false)} onVisit={() => contact.open(a, true)} /></div>
          </div>
        ))}
      </div>
      {contact.modal}
    </div>
  );
}

function Reviews({ a, onChanged }) {
  const { fr, t } = useT();
  const { customer, openLogin } = useAuth() || {};
  const [rows, setRows] = useState([]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => api.get(`/immo/agencies/${a.slug}/reviews`).then((r) => setRows(r.data)).catch(() => {});
  useEffect(() => { load(); }, [a.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    setMsg("");
    try { await api.post(`/immo/agencies/${a.slug}/reviews`, { rating, comment }); setMsg(t("Merci pour votre avis !", "Thanks for your review!")); setComment(""); load(); onChanged(); }
    catch (e) { setMsg(e?.response?.data?.detail?.code === "sample_listing" ? t("Les agences d'exemple ne peuvent pas être notées.", "Sample agencies can't be reviewed.") : t("Envoi impossible, réessayez.", "Could not send, try again.")); }
  };
  return (
    <section className="mt-12" data-testid="immo-reviews">
      <div className="mb-4 flex items-center gap-3"><h2 className="text-xl font-bold">{t("Avis clients", "Customer reviews")}</h2><Stars value={a.rating} count={a.review_count} size={15} /></div>
      <div className="rounded-3xl border border-border p-5">
        {a.is_sample ? <p className="text-sm text-muted-foreground" data-testid="immo-review-sample">{t("Agence d'exemple : les avis sont désactivés.", "Sample agency: reviews are disabled.")}</p> : customer ? (
          <div className="space-y-3" data-testid="immo-review-form">
            <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} data-testid={`immo-review-star-${n}`}><Star size={24} fill={n <= rating ? "#FBBF24" : "none"} color="#FBBF24" /></button>)}</div>
            <textarea rows={2} maxLength={1500} className={`${inp} h-auto py-3`} placeholder={t("Votre expérience (facultatif)", "Your experience (optional)")} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="immo-review-comment" />
            <button disabled={!rating} onClick={submit} className="rounded-full px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50" style={{ background: IMMO }} data-testid="immo-review-submit">{t("Publier mon avis", "Post my review")}</button>
            {msg ? <p className="text-sm text-muted-foreground" data-testid="immo-review-msg">{msg}</p> : null}
          </div>
        ) : <button onClick={() => openLogin?.(`/immo/agency/${a.slug}`)} className="text-sm font-semibold" style={{ color: IMMO }} data-testid="immo-review-login">{t("Connectez-vous pour laisser un avis", "Sign in to leave a review")}</button>}
      </div>
      <div className="mt-4 space-y-3">{rows.map((r) => (
        <div key={r.id} className="rounded-2xl border border-border p-4" data-testid={`immo-review-${r.id}`}>
          <div className="flex items-center gap-2 text-sm"><b>{r.customer_name}</b><span className="flex">{Array.from({ length: r.rating }).map((_, i) => <Star key={i} size={12} fill="#FBBF24" color="#FBBF24" />)}</span><span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString(fr ? "fr-FR" : "en-GB")}</span></div>
          {r.comment ? <p className="mt-1.5 text-sm text-muted-foreground">{r.comment}</p> : null}
        </div>
      ))}</div>
    </section>
  );
}

export function ImmoAgency() {
  const { slug } = useParams();
  const { fr, t } = useT();
  const [a, setA] = useState(null);
  const [missing, setMissing] = useState(false);
  const contact = useContact();
  useEffect(() => { setA(null); immoApi.agency(slug).then(setA).catch(() => setMissing(true)); }, [slug]);
  if (missing) return <div className="py-24 text-center text-xl font-bold" data-testid="immo-agency-missing">{t("Agence introuvable", "Agency not found")}</div>;
  if (!a) return <div className="flex justify-center py-32"><Loader2 className="animate-spin" /></div>;
  const bio = fr ? a.bio_fr : a.bio_en || a.bio_fr;
  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6" data-testid="immo-agency">
      <Link to="/immo/agencies" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="immo-agency-back"><ArrowLeft size={15} />{t("Agences", "Agencies")}</Link>
      <div className="mt-4 flex flex-col gap-6 rounded-3xl border border-border bg-card p-6 lg:flex-row lg:items-center sm:p-8">
        <Logo a={a} size={84} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-3xl font-extrabold" data-testid="immo-agency-name">{a.display_name}</h1>{a.is_verified ? <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `${IMMO}1F`, color: IMMO }}><BadgeCheck size={13} />{t("Vérifié par BAKED", "Verified by BAKED")}</span> : null}{a.is_sample ? <SampleBadge /> : null}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><MapPin size={13} />{a.kind === "broker" ? t("Courtier", "Broker") : t("Agence", "Agency")}{a.address_text ? ` · ${a.address_text}` : ""} · <Stars value={a.rating} count={a.review_count} /></div>
          {a.service_areas?.length ? <div className="mt-2 text-xs text-muted-foreground" data-testid="immo-agency-areas">{t("Zones :", "Areas:")} {a.service_areas.map((s) => s.name).join(", ")}</div> : null}
          {bio ? <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{bio}</p> : null}
        </div>
        <ContactButtons a={a} onMessage={() => contact.open(a, false)} onVisit={() => contact.open(a, true)} />
      </div>
      <h2 className="mb-4 mt-10 text-xl font-bold">{t(`Annonces (${a.properties.length})`, `Listings (${a.properties.length})`)}</h2>
      {a.properties.length ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="immo-agency-listings">{a.properties.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
        : <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="immo-agency-empty">{t("Aucune annonce en ligne pour le moment.", "No live listings yet.")}</div>}
      <Reviews a={a} onChanged={() => immoApi.agency(slug).then(setA).catch(() => {})} />
      {contact.modal}
    </div>
  );
}
