import React from "react";
import { NavLink } from "react-router-dom";
import { BadgeCheck, Home, Inbox, LayoutGrid, LogOut, Plus, UserRound } from "lucide-react";

import { BASE, PURPLE, t } from "./api";
import { useImmoPartner } from "./ImmoPartnerApp";

export function Shell({ children }) {
  const { me, logout, toggleLang } = useImmoPartner();
  const links = [[BASE, LayoutGrid, t("Mes annonces", "My listings"), "nav-listings"], [`${BASE}/listings/new`, Plus, t("Nouvelle annonce", "New listing"), "nav-new"], [`${BASE}/enquiries`, Inbox, t("Messages", "Enquiries"), "nav-enquiries"], [`${BASE}/owner-leads`, Home, t("Propriétaires", "Owners"), "nav-owner-leads"], [`${BASE}/profile`, UserRound, t("Profil", "Profile"), "nav-profile"]];
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0B0910]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-5 h-16">
          <img src="/logos/v2/bimmo-dark.png" alt="bIMMO" className="h-8 w-auto" />
          <span className="hidden sm:inline text-xs uppercase tracking-[0.18em] text-white/40">{t("Partenaire", "Partner")}</span>
          <nav className="ml-auto hidden md:flex items-center gap-1">{links.map(([to, I, label, id]) => (
            <NavLink key={to} end to={to} data-testid={`immo-${id}`} className={({ isActive }) => `inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 h-9 text-sm transition-colors ${isActive ? "bg-white/[0.08] text-white" : "text-white/60 hover:text-white"}`}><I size={15} />{label}</NavLink>
          ))}</nav>
          <div className="ml-auto md:ml-2 flex items-center gap-2">
            <span className="hidden xl:flex max-w-[180px] items-center gap-1.5 truncate whitespace-nowrap text-sm text-white/70" data-testid="immo-shell-name">{me?.profile?.display_name}{me?.profile?.is_verified ? <BadgeCheck size={15} color={PURPLE} /> : null}</span>
            <button onClick={toggleLang} className="text-xs rounded-full border border-white/15 px-3 h-8 text-white/70" data-testid="immo-shell-lang">{t("EN", "FR")}</button>
            <button onClick={logout} className="h-8 w-8 rounded-full border border-white/15 flex items-center justify-center text-white/70 hover:text-white" title={t("Déconnexion", "Sign out")} data-testid="immo-logout"><LogOut size={14} /></button>
          </div>
        </div>
        <nav className="md:hidden flex gap-1 overflow-x-auto px-4 pb-3">{links.map(([to, I, label, id]) => (
          <NavLink key={to} end to={to} data-testid={`immo-m-${id}`} className={({ isActive }) => `shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 h-8 text-xs ${isActive ? "bg-white/[0.1] text-white" : "text-white/60"}`}><I size={13} />{label}</NavLink>
        ))}</nav>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">{children}</main>
    </div>
  );
}
