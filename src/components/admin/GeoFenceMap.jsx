import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { Locate, Loader2 } from "@/lib/icons";

const DEFAULT_CENTER = [6.5244, 3.3792]; // Lagos
const feetToMeters = (ft) => Math.round(ft / 3.28084);

const centerIcon = L.divIcon({
  className: "sqool-fence-marker",
  html: `<div style="width:22px;height:22px;border-radius:50%;background:#2D4EF0;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function Recenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position && position[0] && position[1]) map.setView(position, 16);
  }, [position]);
  return null;
}

/**
 * Interactive map for setting the school geo-fence. Admin drags the pin to set
 * the centre and adjusts the radius with a slider; the circle overlay shows the
 * fence. Calls onChange with { latitude, longitude } or { radius_feet }.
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
  const hasCoords = latitude && longitude;
  const center = hasCoords ? [parseFloat(latitude), parseFloat(longitude)] : DEFAULT_CENTER;
  const radiusMeters = feetToMeters(parseInt(radiusFeet) || 66);

  return (
    <div className="space-y-3">
      <Button variant="outline" className="w-full rounded-xl" onClick={onLocate} disabled={locating}>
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

      <div className="rounded-xl overflow-hidden border border-border h-80" style={{ isolation: "isolate" }}>
        <MapContainer
          center={center}
          zoom={16}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; OpenStreetMap'
          />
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
                pathOptions={{ color: "#2D4EF0", fillColor: "#2D4EF0", fillOpacity: 0.12 }}
              />
            </>
          )}
          <Recenter position={center} />
        </MapContainer>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-sm font-medium">Geo-fence Radius</label>
          <span className="text-sm font-mono text-muted-foreground">
            {radiusMeters} m ({radiusFeet} ft)
          </span>
        </div>
        <input
          type="range"
          min={16}
          max={656}
          step={16}
          value={radiusFeet}
          onChange={(e) => onChange({ radius_feet: parseInt(e.target.value) })}
          className="w-full accent-[#2D4EF0]"
        />
        {gpsAccuracyMeters != null && (
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 font-mono text-primary">
              <Locate className="h-3 w-3" />
              Your GPS accuracy: ±{gpsAccuracyMeters} m
            </span>
            {radiusMeters < gpsAccuracyMeters && (
              <span className="text-warning font-medium">
                Radius is tighter than your GPS error — teachers at the spot may be rejected
              </span>
            )}
          </div>
        )}
        <p className="text-xs text-muted-foreground mt-2">
          Set this to a tight zone around the exact clock-in spot (e.g. the principal's office). Size it a bit larger than your GPS accuracy above.
        </p>
      </div>

      {hasCoords && (
        <p className="text-xs text-muted-foreground font-mono">
          {parseFloat(latitude).toFixed(6)}, {parseFloat(longitude).toFixed(6)}
        </p>
      )}
    </div>
  );
}