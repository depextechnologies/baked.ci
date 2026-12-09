import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Building2, ClipboardList, Home, Search, UserRound } from "lucide-react";

import { IMMO, useT } from "./immo";

function Choice({ to, icon: I, title, text, cta, testid }) {
  return (
    <Link to={to} data-testid={testid} className="group flex flex-col rounded-3xl border border-border bg-card p-6 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-[#A659FF] hover:shadow-[0_24px_50px_-28px_rgba(166,89,255,0.6)]">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: `${IMMO}1F` }}><I size={22} color={IMMO} /></span>
      <div className="mt-5 text-xl font-bold">{title}</div>
      <p className="mt-2 flex-1 text-sm text-muted-foreground">{text}</p>
      <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: IMMO }}>{cta}<ArrowRight size={15} className="transition-transform group-hover:translate-x-1" /></span>
    </Link>
  );
}

const Page = ({ back, eyebrow, title, sub, children, testid }) => (
  <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6" data-testid={testid}>
    <Link to={back} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid={`${testid}-back`}><ArrowLeft size={15} />bIMMO</Link>
    <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: IMMO }}>{eyebrow}</p>
    <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">{title}</h1>
    <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">{sub}</p>
    <div className="mt-10 grid gap-4 md:grid-cols-3">{children}</div>
  </div>
);

export function ListPropertyChooser() {
  const { t } = useT();
  return (
    <Page back="/immo" testid="immo-list-property" eyebrow={t("Publier un bien", "List your property")} title={t("Qui êtes-vous ?", "Who are you?")}
      sub={t("Seuls les agences et courtiers approuvés publient des annonces sur bIMMO. Choisissez votre profil pour continuer.", "Only approved agencies and brokers publish listings on bIMMO. Pick your profile to continue.")}>
      <Choice testid="immo-choice-owner" to="/immo/owner" icon={Home} title={t("Je suis propriétaire", "I'm an owner")} cta={t("Continuer", "Continue")}
        text={t("Vous voulez vendre ou louer votre bien ? BAKED vous met en relation avec une agence ou un courtier vérifié.", "Want to sell or rent your property? BAKED connects you with a verified agency or broker.")} />
      <Choice testid="immo-choice-broker" to="/immo/partner/register?kind=broker" icon={UserRound} title={t("Je suis courtier / agent", "I'm a broker / agent")} cta={t("Ouvrir mon espace", "Open my portal")}
        text={t("Créez votre compte partenaire, publiez vos biens avec photos et recevez les contacts clients.", "Create your partner account, publish properties with photos and receive customer leads.")} />
      <Choice testid="immo-choice-agency" to="/immo/partner/register?kind=agency" icon={Building2} title={t("Je suis une agence immobilière", "I'm a real-estate agency")} cta={t("Inscrire mon agence", "Register my agency")}
        text={t("Inscrivez votre agence, gérez toutes vos annonces et vos demandes au même endroit.", "Register your agency and manage all your listings and leads in one place.")} />
      <div className="md:col-span-3 text-sm text-muted-foreground">{t("Déjà partenaire ?", "Already a partner?")} <Link to="/immo/partner/login" className="font-semibold" style={{ color: IMMO }} data-testid="immo-choice-login">{t("Se connecter au portail", "Sign in to the portal")}</Link></div>
    </Page>
  );
}

export function OwnerOptions() {
  const { t } = useT();
  return (
    <Page back="/immo/list-property" testid="immo-owner" eyebrow={t("Propriétaire", "Owner")} title={t("Comment souhaitez-vous procéder ?", "How would you like to proceed?")}
      sub={t("Votre bien n'est jamais publié directement : une agence ou un courtier vérifié s'en occupe pour vous.", "Your property is never published directly: a verified agency or broker handles it for you.")}>
      <Choice testid="immo-owner-submit" to="/immo/owner/submit" icon={ClipboardList} title={t("Confier mon bien à BAKED", "Let BAKED handle it")} cta={t("Remplir le formulaire", "Fill in the form")}
        text={t("Décrivez votre bien en 2 minutes. L'équipe BAKED le confie à un partenaire vérifié qui vous recontacte.", "Describe your property in 2 minutes. The BAKED team passes it to a verified partner who contacts you.")} />
      <Choice testid="immo-owner-find" to="/immo/agencies" icon={Search} title={t("Trouver un agent moi-même", "Find an agent myself")} cta={t("Voir les agences", "Browse agencies")}
        text={t("Parcourez les agences et courtiers vérifiés, leurs avis et leurs annonces, puis contactez-les directement.", "Browse verified agencies and brokers, their reviews and listings, then contact them directly.")} />
    </Page>
  );
}
