import React, { useState } from "react";
import { Link } from "react-router-dom";
import { APIProvider, AdvancedMarker, InfoWindow, Map } from "@vis.gl/react-google-maps";
import { MapPin } from "lucide-react";

import { IMMO, img, priceLabel, useT } from "./immo";

const KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
const ABIDJAN = { lat: 5.345, lng: -4.01 };
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : `${Math.round(n / 1e3)}k`);

function NoMap({ height }) {
  const { t } = useT();
  return <div className="flex items-center justify-center rounded-2xl border border-border bg-muted text-sm text-muted-foreground" style={{ height }} data-testid="immo-map-unavailable"><MapPin size={16} className="mr-2" />{t("Carte indisponible", "Map unavailable")}</div>;
}

const LIBS = ["places", "geocoding"];
export const ImmoMapsProvider = ({ children }) => (KEY ? <APIProvider apiKey={KEY} libraries={LIBS}>{children}</APIProvider> : children);

export function ImmoResultsMap({ items, center, height = 560 }) {
  const { fr } = useT();
  const [open, setOpen] = useState(null);
  const pins = items.filter((p) => p.lat != null && p.lng != null);
  if (!KEY) return <NoMap height={height} />;
  const sel = pins.find((p) => p.id === open);
  return (
    <div className="overflow-hidden rounded-2xl border border-border" style={{ height }} data-testid="immo-results-map">
        <Map key={center ? `${center.lat},${center.lng}` : "all"} mapId="baked-immo-results" defaultCenter={center || (pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : ABIDJAN)} defaultZoom={center ? 13 : 12} gestureHandling="greedy" disableDefaultUI zoomControl>
          {center ? (
            <AdvancedMarker position={{ lat: center.lat, lng: center.lng }} zIndex={1000}>
              <div className="flex flex-col items-center" data-testid="immo-map-center"><div className="h-5 w-5 rounded-full border-[3px] border-white bg-[#1D9BF0] shadow-lg" /></div>
            </AdvancedMarker>
          ) : null}
          {pins.map((p) => (
            <AdvancedMarker key={p.id} position={{ lat: p.lat, lng: p.lng }} onClick={() => setOpen(p.id)}>
              <div data-testid={`immo-pin-${p.reference}`} className="rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-lg ring-2 ring-white" style={{ background: open === p.id ? "#111" : IMMO }}>{short(p.price)}</div>
            </AdvancedMarker>
          ))}
          {sel ? (
            <InfoWindow position={{ lat: sel.lat, lng: sel.lng }} onCloseClick={() => setOpen(null)} pixelOffset={[0, -30]}>
              <Link to={`/immo/property/${sel.slug}`} className="block w-52 text-black" data-testid="immo-pin-popup">
                {sel.image ? <img src={img(sel.image, 400)} alt="" className="mb-2 h-28 w-full rounded-lg object-cover" /> : null}
                <div className="text-sm font-bold" style={{ color: IMMO }}>{priceLabel(sel, fr)}</div>
                <div className="line-clamp-2 text-xs">{sel.title_fr}</div>
              </Link>
            </InfoWindow>
          ) : null}
        </Map>
    </div>
  );
}

export function ImmoAreaMap({ p, height = 260 }) {
  if (!KEY || p.lat == null) return <NoMap height={height} />;
  const pos = { lat: p.lat, lng: p.lng };
  return (
    <div className="overflow-hidden rounded-2xl border border-border" style={{ height }} data-testid="immo-area-map">
        <Map mapId="baked-immo-area" defaultCenter={pos} defaultZoom={p.exact_location ? 15 : 14} gestureHandling="cooperative" disableDefaultUI zoomControl>
          <AdvancedMarker position={pos}>
            {p.exact_location ? <MapPin size={34} color={IMMO} fill={IMMO} fillOpacity={0.25} /> : <div className="h-24 w-24 rounded-full border-2" style={{ borderColor: IMMO, background: `${IMMO}33` }} />}
          </AdvancedMarker>
        </Map>
    </div>
  );
}
