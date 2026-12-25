import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { Locate, Loader2 } from "@/lib/icons";

const DEFAULT_CENTER = [6.5244, 3.3792]; // Lagos
const MIN_RADIUS_FEET = 80; // ~25 m realistic minimum for consumer GPS
const feetToMeters = (ft) => Math.round(ft / 3.28084);

const TILE_LAYERS = {
  street: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
};

const centerIcon = L.divIcon({
  className: "sqool-fence-marker",
  html: `<div style="width:22px;height:22px;border-radius:50%;background:#0A52D4;border:3px solid white;"></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function Recenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position && position[0] && position[1]) map.setView(position, 17);
  }, [position]);
  return null;
}

/**
 * Interactive map for setting the school geo-fence. Admin drags the pin to set
 * the centre, can toggle Street / Satellite imagery to align with the actual
 * school roof or gate, and adjusts the radius with a slider (min 80 ft / ~25 m).
 */
export default function GeoFenceMap({
  latitude,
  longitude,
  radiusFeet,
  onLocate,
  locating,
  onChange,
  gpsAccuracyMeters,
}) {
  const [mapStyle, setMapStyle] = useState("satellite");
  const hasCoords = latitude && longitude;
  const center = hasCoords ? [parseFloat(latitude), parseFloat(longitude)] : DEFAULT_CENTER;
  const effectiveRadiusFeet = Math.max(MIN_RADIUS_FEET, parseInt(radiusFeet) || 100);
  const radiusMeters = feetToMeters(effectiveRadiusFeet);
  const tile = TILE_LAYERS[mapStyle] || TILE_LAYERS.street;

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1 rounded-none" onClick={onLocate} disabled={locating}>
          {locating ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />Detecting…
            </>
          ) : (
            <>
              <Locate className="h-4 w-4 mr-2" />
              Use My Current Location
            </>
          )}
        </Button>
        <div className="inline-flex border border-[#C3C6D7] dark:border-[#434654] rounded-none shrink-0">
          {["satellite", "street"].map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setMapStyle(mode)}
              className={`px-3 h-10 text-xs font-semibold uppercase tracking-[0.5px] transition-colors duration-100 ease-out rounded-none ${
                mapStyle === mode
                  ? "bg-[#0A52D4] text-white"
                  : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]"
              }`}
            >
              {mode === "satellite" ? "Satellite" : "Street"}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-none overflow-hidden border border-[#C3C6D7] dark:border-[#434654] h-80" style={{ isolation: "isolate" }}>
        <MapContainer
          center={center}
          zoom={17}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer key={mapStyle} url={tile.url} attribution={tile.attribution} />
          {hasCoords && (
            <>
              <Marker
                position={center}
                icon={centerIcon}
                draggable
                eventHandlers={{
                  dragend: (e) => {
                    const { lat, lng } = e.target.getLatLng();
                    onChange({ latitude: lat.toFixed(6), longitude: lng.toFixed(6) });
                  },
                }}
              />
              <Circle
                center={center}
                radius={radiusMeters}
                pathOptions={{ color: "#0A52D4", fillColor: "#0A52D4", fillOpacity: 0.14 }}
              />
            </>
          )}
          <Recenter position={center} />
        </MapContainer>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
            Geo-fence Radius
          </label>
          <span className="text-sm font-mono tabular-nums text-[#191B23] dark:text-[#E1E2ED]">
            {radiusMeters} m ({effectiveRadiusFeet} ft)
          </span>
        </div>
        <input
          type="range"
          min={MIN_RADIUS_FEET}
          max={656}
          step={16}
          value={effectiveRadiusFeet}
          onChange={(e) => onChange({ radius_feet: parseInt(e.target.value) })}
          className="w-full accent-[#0A52D4]"
        />
        {gpsAccuracyMeters != null && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-none border border-[#0A52D4]/20 bg-[#DBE1FF] dark:bg-[#334477] px-2 py-0.5 font-mono text-[#1B2E5F] dark:text-[#DBE1FF]">
              <Locate className="h-3 w-3" />
              Your GPS accuracy: ±{gpsAccuracyMeters} m
            </span>
            {radiusMeters < gpsAccuracyMeters && (
              <span className="text-[#D97706] font-medium">
                Radius is tighter than your GPS error — teachers at the spot may be rejected
              </span>
            )}
          </div>
        )}
        <p className="text-xs text-[#434654] dark:text-[#C3C6D7] mt-2">
          Use Satellite view to place the pin directly on your school gate or building. Minimum {MIN_RADIUS_FEET} ft (~25 m) accounts for indoor GPS drift.
        </p>
      </div>

      {hasCoords && (
        <p className="text-xs text-[#434654] dark:text-[#C3C6D7] font-mono tabular-nums">
          {parseFloat(latitude).toFixed(6)}, {parseFloat(longitude).toFixed(6)}
        </p>
      )}
    </div>
  );
}
