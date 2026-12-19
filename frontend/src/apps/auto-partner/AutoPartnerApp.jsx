import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { BASE, autoPartnerApi, session } from "./api";
import { LoginPage, RegisterPage } from "./AuthPages";
import { Shell } from "./Shell";
import { Spinner } from "./ui";
import Dashboard from "./Dashboard";
import VehicleEditor from "./VehicleEditor";
import ProfilePage from "./ProfilePage";
import ApplicationPage from "./ApplicationPage";
import AgreementPage from "./AgreementPage";
import OwnerLeadsPage from "./OwnerLeadsPage";
import TestDrivesPage from "./TestDrivesPage";

const Ctx = createContext(null);
export const useAutoPartner = () => useContext(Ctx);

function Protected({ children }) {
  const { me, checking } = useAutoPartner();
  const loc = useLocation();
  if (checking) return <Spinner />;
  if (!me) return <Navigate to={`${BASE}/login`} replace state={{ from: loc.pathname }} />;
  return <Shell>{children}</Shell>;
}

export function AutoPartnerApp() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(true);
  const [, setLang] = useState(0);

  const reload = useCallback(async () => {
    if (!session.get()) { setMe(null); setChecking(false); return; }
    try { setMe((await autoPartnerApi.get("/auto/partner/me")).data); } catch { session.clear(); setMe(null); }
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
      <div className="min-h-screen bg-[#0D0A0B] text-white [color-scheme:dark] [&_option]:bg-[#181213] [&_option]:text-white [&_optgroup]:bg-[#181213] [&_optgroup]:font-semibold [&_optgroup]:text-[#FF8A8E]" data-testid="auto-partner-app">
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="application" element={<ApplicationPage />} />
          <Route path="agreement" element={<AgreementPage />} />
          <Route index element={<Protected><Dashboard /></Protected>} />
          <Route path="vehicles/new" element={<Protected><VehicleEditor /></Protected>} />
          <Route path="vehicles/:id" element={<Protected><VehicleEditor /></Protected>} />
          <Route path="profile" element={<Protected><ProfilePage /></Protected>} />
          <Route path="owner-leads" element={<Protected><OwnerLeadsPage /></Protected>} />
          <Route path="test-drives" element={<Protected><TestDrivesPage /></Protected>} />
          <Route path="*" element={<Navigate to={BASE} replace />} />
        </Routes>
      </div>
    </Ctx.Provider>
  );
}
