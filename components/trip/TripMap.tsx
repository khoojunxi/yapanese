"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { Activity } from "@/lib/types";

// CARTO basemaps (named in SPEC.md) now answer "API key required", so we use
// the standard OpenStreetMap tiles, which need no key for light use.
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function numberIcon(n: number, active: boolean, verified: boolean) {
  const size = active ? 40 : 32;
  const bg = !verified ? "#ffffff" : active ? "#f59e0b" : "#0f766e";
  const fg = verified ? "#ffffff" : "#0f766e";
  const border = verified ? "3px solid #ffffff" : "3px dashed #0f766e";
  const style = [
    `width:${size}px`,
    `height:${size}px`,
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "border-radius:9999px",
    `background:${bg}`,
    `color:${fg}`,
    `border:${border}`,
    `font:700 ${active ? 17 : 15}px/1 Arial,sans-serif`,
    "box-shadow:0 2px 8px rgba(19,78,74,.35)",
    "box-sizing:border-box",
  ].join(";");
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="${style}">${n}</div>`,
  });
}

function FitToDay({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
  }, [map, points]);
  return null;
}

export interface TripMapProps {
  activities: Activity[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

export default function TripMap({ activities, activeId, onSelect }: TripMapProps) {
  const points = useMemo(
    () => activities.map((a) => [a.place.lat, a.place.lon] as [number, number]),
    [activities]
  );

  return (
    <MapContainer
      center={points[0] ?? [35.6812, 139.7671]}
      zoom={13}
      scrollWheelZoom={false}
      className="h-full w-full [&_.leaflet-tile-pane]:opacity-80 [&_.leaflet-tile-pane]:saturate-[.35]"
    >
      <TileLayer url={TILES} attribution={ATTRIBUTION} />
      <FitToDay points={points} />
      <Polyline
        positions={points}
        pathOptions={{ color: "#0f766e", weight: 4, opacity: 0.7, dashArray: "1 8", lineCap: "round" }}
      />
      {activities.map((a, i) => (
        <Marker
          key={a.id}
          position={[a.place.lat, a.place.lon]}
          icon={numberIcon(i + 1, a.id === activeId, a.place.verified)}
          zIndexOffset={a.id === activeId ? 1000 : 0}
          eventHandlers={{ click: () => onSelect(a.id) }}
        >
          <Tooltip direction="top" offset={[0, -18]}>
            {a.place.verified ? a.title : `${a.title} (location not verified)`}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
