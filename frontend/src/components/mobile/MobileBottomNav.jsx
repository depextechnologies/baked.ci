import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Home, Grid3x3, Heart, ShoppingCart, User, Layers } from "lucide-react";
import { useApp, useCart } from "../../contexts/BakedContexts";
import { MODULES } from "../../lib/modules";
import { useLocalePath } from "../../i18n/routes";
import { routeToModule } from "../layout/ModuleTabs";

/**
 * MobileBottomNav — 4 tabs + a raised center FAB.
 *
 * ► Module-aware (Fixing_Prompt v5 §3, §6):
 *    Home and Categories now resolve their destination from the currently
 *    active module. Selecting bSHOP changes:
 *        Home       → /shop
 *        Categories → /shop/categories
 *    and switches the active tab tint to SHOP amber. MART / other modules
 *    behave the same way via the `MODULES` registry.
 *
 * ► Cart, Profile and the FAB remain global — they are shared BAKĒD
 *   infrastructure per the requirement ("keep global functionality global").
 */
export const MobileBottomNav = ({ onOpenAppSelector }) => {
  const nav = useNavigate();
  const loc = useLocation();
  const { cart } = useCart();
  const { activeModule, setActiveModule } = useApp();
  const path = useLocalePath();
  // Keep the active module in sync with module routes (e.g. a direct link to /auto) on the mobile shell too.
  const routeModule = routeToModule(loc.pathname);
  React.useEffect(() => {
    const known = routeModule !== "mart" || loc.pathname.startsWith("/mart") || loc.pathname.startsWith("/categories");
    if (known && routeModule !== activeModule) setActiveModule(routeModule);
  }, [routeModule, activeModule, setActiveModule, loc.pathname]);

  // Module accent (Fixing_Prompt v5 §7). Falls back to MART green when the
  // active module isn't in the registry so the UI never blanks.
  const accent = React.useMemo(
    () => (MODULES.find((m) => m.code === activeModule)?.color) || "#77BC1F",
    [activeModule]
  );

  // Per-module route table. Add new marketplaces here in one place.
  const HOME = { mart: "/mart", shop: "/", food: "/food", express: "/send", immo: "/immo", auto: "/auto" };
  const CATS = { mart: "/categories", shop: "/shop/categories", food: "/food", express: "/send", immo: "/immo/search", auto: "/auto/vehicles" };
  // bIMMO / bAUTO have no cart: the 4th tab is the module's favourites instead.
  const listingModule = activeModule === "immo" || activeModule === "auto";
  const fr = (localStorage.getItem("baked_language") || "fr").toLowerCase().startsWith("fr");
  const homePath = HOME[activeModule] || "/mart";
  const categoriesPath = CATS[activeModule] || "/categories";

  const isActive = (paths, exact) =>
    paths.some((p) => (p === "/" || exact ? loc.pathname === p : loc.pathname.startsWith(p)));

  const Item = ({ icon: Icon, label, paths, testid, badge, tint = accent, exact, fill }) => {
    const active = isActive(paths, exact);
    return (
      <button
        data-testid={testid}
        onClick={() => nav(paths[0])}
        className={`flex-1 flex flex-col items-center justify-center gap-0.5 h-14 motion-fast relative ${active ? "" : "opacity-60"}`}
      >
        <Icon size={20} style={active ? { color: tint } : {}} fill={fill && active ? tint : "none"} />
        <span
          className={`text-[10px] font-semibold ${active ? "" : "text-muted-foreground"}`}
          style={active ? { color: tint } : {}}
        >
          {label}
        </span>
        {badge > 0 && (
          <span
            className="absolute top-1.5 right-[calc(50%-18px)] min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
            style={{ backgroundColor: "#FF4C52", color: "white" }}
          >
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </button>
    );
  };

  // Convert `#RRGGBB` → `rgba(r,g,b,a)` so the FAB glow inherits module tone.
  const rgba = (hex, a) => {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };

  return (
    <>
      {/* Floating center FAB — raises above nav bar. Now tinted with the
          active module accent so the UI never lies about context. */}
      <button
        data-testid="m-bnav-fab"
        onClick={onOpenAppSelector}
        className="fixed z-50 left-1/2 -translate-x-1/2 bottom-8 w-14 h-14 rounded-full flex items-center justify-center shadow-2xl motion-normal active:scale-95"
        style={{
          background: `linear-gradient(135deg, ${accent} 0%, ${rgba(accent, 0.7)} 100%)`,
          boxShadow: `0 8px 24px -6px ${rgba(accent, 0.6)}, 0 0 0 4px hsl(var(--background))`,
        }}
        aria-label="Open BAKĒD apps"
      >
        <Layers size={24} strokeWidth={2.5} color="#0a1200" />
      </button>

      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-stretch">
          <Item
            icon={Home}
            label={listingModule && fr ? "Accueil" : "Home"}
            paths={listingModule ? [homePath] : [homePath, ...(activeModule === "shop" ? ["/shop"] : ["/mart"])]}
            exact={listingModule}
            testid="m-bnav-home"
          />
          <Item
            icon={Grid3x3}
            label={listingModule && fr ? "Catégories" : "Categories"}
            paths={listingModule ? [categoriesPath, activeModule === "immo" ? "/immo/property" : "/auto/vehicles/"] : [categoriesPath, ...(activeModule === "shop" ? ["/shop/c"] : ["/categories"])]}
            testid="m-bnav-categories"
          />
          {/* Spacer for FAB */}
          <div className="w-14 shrink-0" aria-hidden />
          {listingModule
            ? <Item icon={Heart} fill label={fr ? "Favoris" : "Favourites"} paths={[`/${activeModule}/favourites`]} testid="m-bnav-favourites" />
            : <Item icon={ShoppingCart} label="Cart" paths={[path("cart"), "/cart", "/panier"]} badge={cart.item_count} testid="m-bnav-cart" tint="#77BC1F" />}
          <Item icon={User} label={listingModule && fr ? "Profil" : "Profile"} paths={[path("profile"), "/profile", "/compte", path("orders"), "/orders", "/commandes"]} testid="m-bnav-profile" tint={listingModule ? accent : "#77BC1F"} />
        </div>
      </nav>
    </>
  );
};
