import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";

import { BASE, immoApi, session } from "./api";
import { LoginPage, RegisterPage } from "./AuthPages";
import { Shell } from "./Shell";
import Dashboard from "./Dashboard";
import ListingEditor from "./ListingEditor";
import ProfilePage from "./ProfilePage";
import EnquiriesPage from "./EnquiriesPage";
import OwnerLeadsPage from "./OwnerLeadsPage";
import ApplicationPage from "./ApplicationPage";

const Ctx = createContext(null);
export const useImmoPartner = () => useContext(Ctx);

function Protected({ children }) {
  const { me, checking } = useImmoPartner();
  const loc = useLocation();
  if (checking) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin" /></div>;
  if (!me) return <Navigate to={`${BASE}/login`} replace state={{ from: loc.pathname }} />;
  return <Shell>{children}</Shell>;
}

export function ImmoPartnerApp() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(true);
  const [, setLang] = useState(0);

  const reload = useCallback(async () => {
    if (!session.get()) { setMe(null); setChecking(false); return; }
    try { setMe((await immoApi.get("/immo/partner/me")).data); } catch { session.clear(); setMe(null); }
    setChecking(false);
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const value = {
    me, checking, reload,
    logout: () => { session.clear(); setMe(null); },
    toggleLang: () => { localStorage.setItem("baked_language", (localStorage.getItem("baked_language") || "fr").startsWith("fr") ? "en" : "fr"); setLang((n) => n + 1); },
  };

  return (
    <Ctx.Provider value={value}>
      <div className="min-h-screen bg-[#0B0910] text-white [color-scheme:dark] [&_option]:bg-[#141019] [&_option]:text-white [&_optgroup]:bg-[#141019] [&_optgroup]:font-semibold [&_optgroup]:text-[#C9A2FF]" data-testid="immo-partner-app">
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="application" element={<ApplicationPage />} />
          <Route index element={<Protected><Dashboard /></Protected>} />
          <Route path="listings/new" element={<Protected><ListingEditor /></Protected>} />
          <Route path="listings/:id" element={<Protected><ListingEditor /></Protected>} />
          <Route path="enquiries" element={<Protected><EnquiriesPage /></Protected>} />
          <Route path="owner-leads" element={<Protected><OwnerLeadsPage /></Protected>} />
          <Route path="profile" element={<Protected><ProfilePage /></Protected>} />
          <Route path="*" element={<Navigate to={BASE} replace />} />
        </Routes>
      </div>
    </Ctx.Provider>
  );
}
