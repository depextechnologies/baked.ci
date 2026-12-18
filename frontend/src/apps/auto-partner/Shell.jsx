import React from "react";
import { Link, NavLink } from "react-router-dom";
import { BadgeCheck, CalendarClock, ExternalLink, Handshake, LayoutGrid, LogOut, Plus, UserRound } from "lucide-react";

import { BASE, LOGO, RED, t } from "./api";
import { useAutoPartner } from "./AutoPartnerApp";

export function Shell({ children }) {
  const { me, logout, toggleLang } = useAutoPartner();
  const links = [[BASE, LayoutGrid, t("Mes véhicules", "My vehicles"), "nav-vehicles"], [`${BASE}/vehicles/new`, Plus, t("Ajouter un véhicule", "Add a vehicle"), "nav-new"], [`${BASE}/test-drives`, CalendarClock, t("Essais", "Test drives"), "nav-test-drives"], [`${BASE}/owner-leads`, Handshake, t("Propriétaires", "Owners"), "nav-owner-leads"], [`${BASE}/profile`, UserRound, t("Profil", "Profile"), "nav-profile"]];
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0D0A0B]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-5">
          <img src={LOGO} alt="bAUTO" className="h-8 w-auto" />
          <span className="hidden text-xs uppercase tracking-[0.18em] text-white/40 sm:inline">{t("Partenaire", "Partner")}</span>
          <nav className="ml-auto hidden items-center gap-1 md:flex">{links.map(([to, I, label, id]) => (
            <NavLink key={to} end to={to} data-testid={`auto-${id}`} className={({ isActive }) => `inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm transition-colors ${isActive ? "bg-white/[0.08] text-white" : "text-white/60 hover:text-white"}`}><I size={15} />{label}</NavLink>
          ))}</nav>
          <div className="ml-auto flex items-center gap-2 md:ml-2">
            {me?.profile?.slug ? <Link to={`/auto/dealers/${me.profile.slug}`} target="_blank" className="hidden h-8 items-center gap-1.5 rounded-full border border-white/15 px-3 text-xs text-white/70 lg:inline-flex" data-testid="auto-shell-public"><ExternalLink size={13} />{t("Ma vitrine", "My showroom")}</Link> : null}
            <span className="hidden max-w-[180px] items-center gap-1.5 truncate whitespace-nowrap text-sm text-white/70 xl:flex" data-testid="auto-shell-name">{me?.profile?.display_name}{me?.profile?.is_verified ? <BadgeCheck size={15} color={RED} /> : null}</span>
            <button onClick={toggleLang} className="h-8 rounded-full border border-white/15 px-3 text-xs text-white/70" data-testid="auto-shell-lang">{t("EN", "FR")}</button>
            <button onClick={logout} className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-white/70 hover:text-white" title={t("Déconnexion", "Sign out")} data-testid="auto-logout"><LogOut size={14} /></button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-3 md:hidden">{links.map(([to, I, label, id]) => (
          <NavLink key={to} end to={to} data-testid={`auto-m-${id}`} className={({ isActive }) => `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs ${isActive ? "bg-white/[0.1] text-white" : "text-white/60"}`}><I size={13} />{label}</NavLink>
        ))}</nav>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">{children}</main>
    </div>
  );
}
