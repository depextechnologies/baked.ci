import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useApp, useAuth, useCart } from "../../contexts/BakedContexts";
import { formatMoney } from "../../lib/i18n";
import { useLocalePath } from "../../i18n/routes";
import { getCartTheme, lineAccent } from "../../lib/cartTheme";
import { QuantityStepper } from "../../components/mobile/QuantityStepper";
import { Button } from "../../components/ui/button";
import { ArrowLeft, Trash2, ShoppingBag, ShieldCheck, Info, Sparkles, ShoppingCart } from "lucide-react";

export const MobileCart = () => {
  const { t } = useTranslation("customer");
  const nav = useNavigate();
  const path = useLocalePath();
  const { country } = useApp();
  const { cart, quote, loaded: cartLoaded, updateItem, removeItem } = useCart();
  const { customer, openLogin } = useAuth() || {};
  const [note, setNote] = useState("");
  // Mobile cart follows the same three-mode branding as CartPage
  // (Fixing_Prompt v14 §4/§7). SHOP-only basket → gold, mixed → neutral.
  const theme = getCartTheme(cart);
  const ccy = country?.currency_symbol || country?.currency;

  // Backend quote is the SINGLE source of truth for subtotal / fees / total
  // (fixing_prompt P0 — mobile and desktop must never diverge). The local
  // fallbacks below only run when `quote` is null (first paint, offline,
  // backend error) so the UI never flashes stale numbers.
  const items = cart.items || [];
  const martItems = items.filter((i) => i.module !== "shop" && i.module !== "food");
  const shopItems = items.filter((i) => i.module === "shop");
  const foodItems = items.filter((i) => i.module === "food");
  const hasMart = martItems.length > 0;
  const hasShop = shopItems.length > 0;
  const hasFood = foodItems.length > 0;

  const martSubtotal = quote?.mart?.subtotal ?? (cart.mart?.subtotal ?? 0);
  const shopSubtotal = quote?.shop?.subtotal ?? (cart.shop?.subtotal ?? 0);
  const foodSubtotal = quote?.food?.subtotal ?? (cart.food?.subtotal ?? 0);
  const subtotal     = quote?.subtotal        ?? (martSubtotal + shopSubtotal + foodSubtotal);
  const martDelivery = quote?.mart?.delivery_fee ?? 0;
  const foodDelivery = quote?.food?.delivery_fee ?? 0;
  const total        = quote?.total ?? (subtotal + martDelivery + foodDelivery);
  // v1.1 — no minimum-order block; backend enforces this authoritatively.
  const minOrderOk   = true;
  const savings = martItems.reduce((s, i) => {
    const p = i.product || {};
    const strike = p.compare_at_price || p.original_price;
    return s + (strike && strike > p.price ? (strike - p.price) * i.quantity : 0);
  }, 0);

  const goCheckout = () => {
    // Guest → open the existing sign-in modal with /checkout as the return
    // destination. `openLogin` persists it to sessionStorage so the customer
    // lands directly on checkout after login with the (merged) cart intact.
    if (!customer) { openLogin?.(path("checkout")); return; }
    // Always route to the unified /checkout (MobileCheckout) — it handles
    // MART, SHOP and mixed carts internally.
    nav(path("checkout"));
  };

  if (!cart.items?.length) {
    if (!cartLoaded) return <div className="p-8 text-sm text-muted-foreground">Loading cart…</div>;
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-6 text-center pb-16">
        <div className="w-24 h-24 rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: "#77BC1F22", color: "#77BC1F" }}>
          <ShoppingBag size={40} />
        </div>
        <div className="text-lg font-bold">{t("cart.empty_title")}</div>
        <div className="text-xs text-muted-foreground mt-1">{t("cart.empty_subtitle")}</div>
        <Button data-testid="m-cart-shop" onClick={() => nav("/mart")} className="baked-btn mt-6 h-11 px-6 font-bold text-black" style={{ backgroundColor: "#77BC1F" }}>
          {t("cart.empty_cta")}
        </Button>
      </div>
    );
  }

  return (
    <div className="pb-40">
      {/* Sub header */}
      <div className="px-4 pt-2 pb-3 flex items-center gap-2">
        <button data-testid="m-cart-back" onClick={() => nav(-1)} className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center"><ArrowLeft size={16} /></button>
        <div className="flex-1 min-w-0">
          <div className="text-base font-bold">{t("cart.title")} <span className="text-xs text-muted-foreground font-normal">({t("cart.item_count", { count: cart.item_count || 0 })})</span></div>
          {savings > 0 && <div className="text-[11px]" style={{ color: "#77BC1F" }}>You&apos;re saving {formatMoney(savings, country?.currency, ccy)} on this order</div>}
        </div>
      </div>

      {/* Delivery notice */}
      <div className="mx-4 baked-card p-3 flex items-center gap-2.5 border" style={{ backgroundColor: "#77BC1F14", borderColor: "#77BC1F55" }}>
        <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "#77BC1F", color: "#0a1200" }}><Sparkles size={14} /></div>
        <div className="text-[11px] leading-snug">Delivery in <span className="font-bold" style={{ color: "#77BC1F" }}>{country?.delivery_eta_min}</span> · Freshness guaranteed</div>
      </div>

      {/* Items list */}
      <div className="px-4 mt-3 space-y-3">
        {cart.items.map((i) => {
          const isShop = i.module === "shop";
          const isFood = i.module === "food";
          // SHOP items carry a slightly different shape — normalise so the row
          // renders regardless of module.
          const p = isShop
            ? {
                name: i.title || i.product?.title,
                image: (i.images || i.product?.images || i.variant?.images || [])[0],
                unit: i.variant?.sku || "",
                price: i.unit_price ?? i.variant?.price ?? 0,
                currency: i.currency || i.variant?.currency,
              }
            : (i.product || {});
          const strike = p.compare_at_price || p.original_price;
          const off = strike && strike > p.price ? Math.round(((strike - p.price) / strike) * 100) : 0;
          // Badge colour + label follow the item's REAL module, not whatever
          // tab the customer is currently browsing. This is the bug the
          // mobile cart used to have — FOOD items showed as MART because
          // the badge check only distinguished SHOP vs non-SHOP.
          const badge = isShop
            ? { label: "bSHOP", bg: "rgba(29,155,240,.15)", fg: "#1D9BF0", bd: "rgba(29,155,240,.3)" }
            : isFood
              ? { label: "bFOOD", bg: "rgba(242,105,36,.15)", fg: "#F26924", bd: "rgba(242,105,36,.3)" }
              : { label: "MART", bg: "rgba(119,188,31,.15)", fg: "#77BC1F", bd: "rgba(119,188,31,.3)" };
          return (
            <div key={i.id} data-testid={`m-cart-line-${i.id}`} className="baked-card bg-card border border-border p-3 flex gap-3">
              <div className="w-16 h-16 rounded-lg overflow-hidden bg-secondary/40 shrink-0">
                {p.image && <img src={p.image} alt={p.name} className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        data-testid={`m-cart-badge-${i.id}`}
                        data-cart-module-badge={i.id}
                        className="text-[9px] uppercase tracking-widest font-semibold px-1.5 py-0.5 rounded shrink-0"
                        style={{
                          background: badge.bg,
                          color: badge.fg,
                          border: `1px solid ${badge.bd}`,
                        }}
                      >
                        {badge.label}
                      </span>
                      <div className="text-sm font-semibold leading-snug line-clamp-2">{p.name}</div>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{p.unit || "1 pc"}</div>
                    {isShop && i.variant?.attributes && Object.keys(i.variant.attributes).length > 0 && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {Object.entries(i.variant.attributes).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                      </div>
                    )}
                  </div>
                  <button data-testid={`m-cart-del-${i.id}`} onClick={() => removeItem(i.id)} className="w-7 h-7 rounded-full flex items-center justify-center bg-secondary/60 shrink-0 hover:bg-red-500/20 text-muted-foreground hover:text-red-500 motion-fast">
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-sm font-bold">{formatMoney((i.line_total ?? p.price * i.quantity), p.currency, ccy)}</span>
                    {strike && strike > p.price && <span className="text-[11px] text-muted-foreground line-through">{formatMoney(strike * i.quantity, p.currency, ccy)}</span>}
                    {off > 0 && <span className="text-[10px] font-bold" style={{ color: "#77BC1F" }}>{off}%</span>}
                  </div>
                  <QuantityStepper value={i.quantity} onDecrement={() => i.quantity <= 1 ? removeItem(i.id) : updateItem(i.id, i.quantity - 1)} onIncrement={() => updateItem(i.id, i.quantity + 1)} size="sm" testid={`m-cart-qty-${i.id}`} accent={lineAccent(i)} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Order note */}
      <div className="px-4 mt-4">
        <div className="text-[11px] text-muted-foreground mb-1.5">Add a note</div>
        <textarea data-testid="m-cart-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Leave delivery instructions or gift notes" className="w-full baked-input bg-secondary p-3 text-xs" />
      </div>

      {/* Order summary */}
      <div className="px-4 mt-4">
        <div className="baked-card bg-card border border-border p-4">
          <div className="text-sm font-bold mb-3">{t("checkout.order_summary")}</div>
          <div className="space-y-2 text-xs">
            {hasMart && (
              <Row data-testid="cart-summary-mart-subtotal" label={<span>MART {t("cart.subtotal").toLowerCase()} <span className="text-[10px] text-muted-foreground">({cart.mart?.item_count ?? martItems.reduce((s,i)=>s+i.quantity,0)})</span></span>} value={formatMoney(martSubtotal, country?.currency, ccy)} />
            )}
            {hasFood && (
              <Row data-testid="cart-summary-food-subtotal" label={<span>FOOD {t("cart.subtotal").toLowerCase()} <span className="text-[10px] text-muted-foreground">({foodItems.reduce((s,i)=>s+i.quantity,0)})</span></span>} value={formatMoney(foodSubtotal, country?.currency, ccy)} />
            )}
            {hasShop && (
              <Row data-testid="cart-summary-shop-subtotal" label={<span>SHOP {t("cart.subtotal").toLowerCase()} <span className="text-[10px] text-muted-foreground">({cart.shop?.item_count ?? shopItems.reduce((s,i)=>s+i.quantity,0)})</span></span>} value={formatMoney(shopSubtotal, country?.currency, ccy)} />
            )}
            <Row label={t("cart.subtotal")} value={formatMoney(subtotal, country?.currency, ccy)} />
            {hasMart && (
              <Row data-testid="cart-summary-mart-delivery" label={`${t("cart.delivery_fee")} (bMART)`} value={martDelivery === 0 ? <span style={{ color: "#77BC1F" }}>{t("cart.delivery_free").toUpperCase()}</span> : formatMoney(martDelivery, country?.currency, ccy)} />
            )}
            {hasFood && (
              <Row data-testid="cart-summary-food-delivery" label={`${t("cart.delivery_fee")} (bFOOD)`} value={foodDelivery === 0 ? <span style={{ color: "#77BC1F" }}>{t("cart.delivery_free").toUpperCase()}</span> : formatMoney(foodDelivery, country?.currency, ccy)} />
            )}
            {hasShop && (
              <Row label={`${t("cart.delivery_fee")} (bSHOP)`} value={<span className="text-[10px] text-muted-foreground">{t("cart.delivery_shop_note")}</span>} />
            )}
            {savings > 0 && <Row label="Discount" value={<span style={{ color: "#77BC1F" }}>- {formatMoney(savings, country?.currency, ccy)}</span>} />}
            <div className="h-px bg-border my-2" />
            <div className="flex items-center justify-between text-sm font-bold pt-1">
              <span>{t("cart.total")}</span>
              <span data-testid="m-cart-total">{formatMoney(total, country?.currency, ccy)}</span>
            </div>
            <div data-testid="cart-summary-total" className="sr-only">{formatMoney(total, country?.currency, ccy)}</div>
          </div>
        </div>
      </div>

      {/* Min-order banner removed in v1.1 (fixing_prompt §8) — the pricing
          engine owns eligibility now and no minimum is enforced for FOOD /
          MART / SHOP. Keeping the component commented out intentionally so
          we remember NOT to re-add it. */}

      {/* Trust strip */}
      <div className="px-4 mt-3 flex items-center justify-center gap-4 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1"><ShieldCheck size={11} /> Secure payments</span>
        <span className="flex items-center gap-1"><Info size={11} /> 24/7 support</span>
      </div>

      {/* Sticky checkout footer */}
      <div className="fixed bottom-16 left-0 right-0 z-30 bg-card border-t border-border pb-[env(safe-area-inset-bottom)]">
        <div className="px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[10px] text-muted-foreground">Total (Incl. VAT)</div>
            <div className="text-lg font-bold leading-none">{formatMoney(total, country?.currency, ccy)}</div>
          </div>
          <Button data-testid="m-cart-checkout" disabled={customer && !minOrderOk} onClick={goCheckout} className="baked-btn h-12 px-6 font-bold disabled:opacity-60 disabled:cursor-not-allowed" style={{ backgroundColor: theme.accent, color: theme.text_on }}>
            <ShoppingCart size={16} className="mr-1.5" />
            {!customer ? t("cart.sign_in_to_checkout") : (minOrderOk ? t("cart.checkout_cta") : t("cart.empty_cta"))}
          </Button>
        </div>
      </div>
    </div>
  );
};

const Row = ({ label, value, "data-testid": testId }) => (
  <div className="flex items-center justify-between" data-testid={testId}>
    <span className="text-muted-foreground">{label}</span>
    <span className="font-semibold">{value}</span>
  </div>
);
