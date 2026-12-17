import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AdminProvider } from "@/contexts/AdminContext";
import { Toaster } from "@/components/ui/sonner";
import { CustomerApp } from "@/apps/customer/CustomerApp";
import { AdminApp } from "@/apps/admin/AdminApp";
import { PartnerLandingApp } from "@/apps/partner-landing/PartnerLandingApp";
import { PartnerHubApp } from "@/apps/partner-hub/PartnerHubApp";
import { PartnerPortalApp } from "@/apps/partner-portal/PartnerPortalApp";
import { ImmoPartnerApp } from "@/apps/immo-partner/ImmoPartnerApp";
import { AutoPartnerApp } from "@/apps/auto-partner/AutoPartnerApp";
import { FoodPartnerApp } from "@/apps/foodbaked/PartnerApp";
import { FoodSellersApp } from "@/apps/foodbaked/SellersApp";
import MyReservationsPage from "@/apps/foodbaked/pages/MyReservationsPage";
import {
  RestaurantMicrosite,
  RestaurantOverview,
  RestaurantOrderTab,
  RestaurantMenuTab,
  RestaurantPhotosTab,
  RestaurantReviewsTab,
  RestaurantReservationsTab,
  LegacyDetailRedirect,
} from "@/apps/foodbaked/pages/RestaurantMicrosite";
import { DriverApp } from "@/apps/driver/DriverApp";
import { SendTrackApp } from "@/apps/send-track/SendTrackApp";
import { SellerApp } from "@/apps/martbaked-sellers/SellerApp";
import { SellerPortalApp } from "@/apps/martbaked-sellers/SellerPortalApp";

/**
 * Legacy /shopbaked/* URLs are redirected to /shop/* so the SHOP tab
 * lives inside the customer shell with the same MART / SEND / … tab bar.
 * Any bookmarked/deep-linked `/shopbaked/c/mode-femme` → `/shop/c/mode-femme`.
 */
const ShopbakedRedirect = () => {
  const { pathname, search } = useLocation();
  const target = pathname.replace(/^\/shopbaked/, "/shop") + search;
  return <Navigate to={target} replace />;
};

/**
 * App.js — thin dispatcher (Phase 1a v2.0 monorepo refactor).
 *
 * Per Fixing_Prompt.docx v2.0, the source of truth for each independently-
 * deployable frontend now lives under `src/apps/*`:
 *   /admin/*         → apps/admin/AdminApp        (production: admin.baked.ci)
 *   /partner/*       → apps/partner-hub/*         (production: partner.baked.ci)
 *   /Sell-on-baked/* → apps/partner-landing/*     (production: sell.baked.ci)
 *   /*               → apps/customer/CustomerApp  (production: baked.ci)
 *
 * `GoogleOAuthProvider` wraps every app so any dialog (customer login,
 * partner sign-in, admin) can invoke `<GoogleLogin>`/`useGoogleLogin`
 * without prop-drilling. It must always be mounted, even when no client ID
 * is configured: `useGoogleLogin` (see PhoneLoginDialog) requires this
 * provider as an ancestor and is called unconditionally from a
 * dialog that's mounted globally, not just when the login dialog opens.
 * We fall back to a placeholder ID rather than the real (possibly empty)
 * one — Google's SDK only checks that client_id is *present* at init time,
 * so an empty string throws immediately on load, but a placeholder loads
 * fine and only fails later if a user actually attempts to sign in, which
 * `PhoneLoginDialog.startGoogle()` already blocks when unconfigured.
 */
const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;

const App = () => (
  <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID || "not-configured"}>
    <BrowserRouter>
      <AdminProvider>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/partner-portal/*" element={<PartnerPortalApp />} />
          <Route path="/immo/partner/*" element={<ImmoPartnerApp />} />
          <Route path="/immo/agent" element={<Navigate to="/immo/partner/register" replace />} />
          <Route path="/immo/broker" element={<Navigate to="/immo/partner/register" replace />} />
          <Route path="/auto/partner/*" element={<AutoPartnerApp />} />
          <Route path="/driver/*" element={<DriverApp />} />
          <Route path="/send/track/:jobId" element={<SendTrackApp />} />
          {/* Restaurant Partner Portal — bFOOD. Registered BEFORE the
              generic /partner/* hub because React Router matches most-specific. */}
          <Route path="/partner/food/*" element={<FoodPartnerApp />} />
          <Route path="/partner/*" element={<PartnerHubApp />} />
          {/* bFOOD — Sellers / Onboarding portal at /foodbaked/sellers. */}
          <Route path="/foodbaked/sellers/*" element={<FoodSellersApp />} />
          {/* bFOOD — Customer's own reservations. */}
          <Route path="/foodbaked/reservations/me" element={<MyReservationsPage />} />
          <Route path="/Sell-on-baked/*" element={<PartnerLandingApp />} />
          <Route path="/martbaked/sellers/portal/*" element={<SellerPortalApp legacy />} />
          <Route path="/martbaked/:sellerSlug/portal/*" element={<SellerPortalApp />} />
          {/* SHOP-branded portal path — same SellerPortalApp, just under
              /shopbaked/{slug}/portal so SHOP sellers get a coherent URL
              identity (Fixing_Prompt v13). Module-gating already lives on
              the Supplier.modules[] array; this route just swaps the prefix. */}
          <Route path="/shopbaked/:sellerSlug/portal/*" element={<SellerPortalApp module="shop" />} />
          <Route path="/martbaked/sellers/*" element={<SellerApp module="mart" />} />
          {/* bSHOP sellers — reuses SellerApp with SHOP branding. Post-
              login they land in /shopbaked/{slug}/portal (SHOP-branded URL).
              Supplier data model is still unified across modules. */}
          <Route path="/shopbaked/sellers/*" element={<SellerApp module="shop" />} />
          <Route path="/shopbaked" element={<Navigate to="/shop" replace />} />
          <Route path="/shopbaked/*" element={<ShopbakedRedirect />} />
          <Route path="/*" element={<CustomerApp />} />
        </Routes>
        <Toaster position="top-right" theme="dark" />
      </AdminProvider>
    </BrowserRouter>
  </GoogleOAuthProvider>
);

export default App;
