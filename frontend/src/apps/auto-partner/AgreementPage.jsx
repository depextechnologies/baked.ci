import React from "react";
import { Printer } from "lucide-react";

import { RED, t } from "./api";

const CLAUSES = [
  ["Objet", "Purpose", "BAKED met à disposition du Partenaire la plateforme bAUTO pour présenter des véhicules à la vente et recevoir des contacts d'acheteurs. BAKED n'est ni vendeur, ni intermédiaire financier : la vente, le paiement et la livraison se font directement entre le Partenaire et l'acheteur.", "BAKED provides the Partner with the bAUTO platform to present vehicles for sale and receive buyer contacts. BAKED is neither the seller nor a financial intermediary: sale, payment and handover happen directly between the Partner and the buyer."],
  ["Exactitude des annonces", "Listing accuracy", "Le Partenaire garantit que chaque véhicule publié existe, est disponible, et que les informations (prix, kilométrage, année, historique, photos) sont exactes. Il retire ou marque « vendu » tout véhicule qui n'est plus disponible.", "The Partner guarantees that every vehicle listed exists, is available, and that the information (price, mileage, year, history, photos) is accurate. The Partner removes or marks as sold any vehicle no longer available."],
  ["Droit de vendre", "Right to sell", "Le Partenaire déclare détenir les titres de propriété ou mandats nécessaires et s'engage à présenter les documents du véhicule (carte grise, factures) à tout acheteur.", "The Partner declares holding the necessary ownership titles or mandates and agrees to show the vehicle documents (registration card, invoices) to any buyer."],
  ["Vérification BAKED", "BAKED review", "BAKED peut vérifier, refuser, suspendre ou retirer une annonce ou un compte en cas d'information inexacte, de plainte ou de non-respect du présent contrat.", "BAKED may review, refuse, suspend or remove a listing or account in case of inaccurate information, complaints or breach of this agreement."],
  ["Données personnelles", "Personal data", "Les coordonnées des acheteurs reçues via bAUTO ne servent qu'à traiter leur demande et ne sont ni revendues ni utilisées pour d'autres finalités.", "Buyer contact details received through bAUTO are used only to handle their request and are never resold or used for other purposes."],
  ["Durée et résiliation", "Term and termination", "Le contrat prend effet à l'approbation du compte et peut être résilié par chaque partie à tout moment par écrit.", "The agreement takes effect when the account is approved and may be terminated by either party at any time in writing."],
];

export default function AgreementPage() {
  return (
    <div className="min-h-screen bg-white text-zinc-900" data-testid="auto-agreement-page">
      <div className="mx-auto max-w-3xl px-8 py-12 print:py-0">
        <div className="flex items-center justify-between print:hidden">
          <img src="/logos/v2/bauto-light.png" alt="bAUTO" className="h-10 w-auto" />
          <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white" style={{ background: RED }} data-testid="auto-agreement-print"><Printer size={16} />{t("Imprimer / PDF", "Print / PDF")}</button>
        </div>
        <h1 className="mt-10 text-3xl font-bold">{t("Contrat partenaire BAKED — bAUTO", "BAKED partner agreement — bAUTO")}</h1>
        <p className="mt-2 text-sm text-zinc-500">{t("Concessionnaires et courtiers automobiles · Côte d'Ivoire", "Car dealerships and brokers · Côte d'Ivoire")}</p>
        <ol className="mt-8 space-y-5">{CLAUSES.map(([fr, en, bfr, ben], i) => (
          <li key={en}><div className="font-semibold">{i + 1}. {t(fr, en)}</div><p className="mt-1 text-sm leading-relaxed text-zinc-700">{t(bfr, ben)}</p></li>))}</ol>
        <div className="mt-12 grid gap-10 sm:grid-cols-2">
          {[t("Raison sociale / nom du partenaire", "Partner business name"), t("Nom et fonction du signataire", "Signatory name and role"), t("Date", "Date"), t("Signature et cachet", "Signature and stamp")].map((l) => (
            <div key={l}><div className="h-12 border-b border-zinc-400" /><div className="mt-1 text-xs text-zinc-500">{l}</div></div>))}
        </div>
        <p className="mt-10 text-xs text-zinc-500">{t("Signez ce document, puis joignez-le (scan ou photo) dans votre demande d'inscription.", "Sign this document, then attach it (scan or photo) to your registration.")}</p>
      </div>
    </div>
  );
}
