"use client";

import { useEffect, useRef, useState } from "react";
import GlobeGL, { type GlobeMethods } from "react-globe.gl";
import GlobePlaceholder from "./GlobePlaceholder";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export interface GlobeTarget {
  lat: number;
  lng: number;
}

const KL = { lat: 3.139, lng: 101.6869 };

// Popular trips from Kuala Lumpur, drawn as soft arcs.
const CITIES = [
  { name: "Tokyo", lat: 35.6762, lng: 139.6503 },
  { name: "Seoul", lat: 37.5665, lng: 126.978 },
  { name: "Bangkok", lat: 13.7563, lng: 100.5018 },
  { name: "Taipei", lat: 25.033, lng: 121.5654 },
  { name: "Bali", lat: -8.4095, lng: 115.1889 },
  { name: "Sydney", lat: -33.8688, lng: 151.2093 },
  { name: "Istanbul", lat: 41.0082, lng: 28.9784 },
  { name: "London", lat: 51.5072, lng: -0.1276 },
  { name: "Dubai", lat: 25.2048, lng: 55.2708 },
];

const ARCS = CITIES.map((c) => ({
  startLat: KL.lat,
  startLng: KL.lng,
  endLat: c.lat,
  endLng: c.lng,
}));

const POINTS = [{ ...KL, name: "Kuala Lumpur", home: true }, ...CITIES];

export default function Globe({ target }: { target?: GlobeTarget | null }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const [size, setSize] = useState(0);
  const [webgl] = useState(hasWebGL); // this component only runs in the browser
  const [ready, setReady] = useState(false);

  // Keep the globe square and as wide as its box.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setSize(Math.round(entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fly to the chosen destination.
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !target) return;
    const controls = g.controls();
    controls.autoRotate = false;
    g.pointOfView({ lat: target.lat, lng: target.lng, altitude: 1.1 }, 1200);
  }, [target]);

  function onReady() {
    const g = globeRef.current;
    if (!g) return;
    const controls = g.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.6;
    controls.enableZoom = false; // let the page scroll on phones
    g.pointOfView({ lat: 18, lng: 100, altitude: 1.65 }, 0);
    setReady(true);
  }

  if (!webgl) return <GlobePlaceholder />;

  return (
    <div ref={wrapRef} className="relative aspect-square w-full" aria-hidden="true">
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          ready ? "opacity-0" : "opacity-100"
        }`}
      >
        <GlobePlaceholder />
      </div>
      {size > 0 && (
        <GlobeGL
          ref={globeRef}
          width={size}
          height={size}
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="/globe/earth-day.jpg"
          showAtmosphere
          atmosphereColor="#5eead4"
          atmosphereAltitude={0.18}
          arcsData={ARCS}
          arcColor={() => ["rgba(251,191,36,0.35)", "rgba(251,191,36,1)"]}
          arcStroke={1.1}
          arcAltitudeAutoScale={0.45}
          arcDashLength={0.5}
          arcDashGap={0.25}
          arcDashAnimateTime={3500}
          pointsData={POINTS}
          pointColor={(d: object) =>
            (d as { home?: boolean }).home ? "#f59e0b" : "#ffffff"
          }
          pointAltitude={0.01}
          pointRadius={(d: object) => ((d as { home?: boolean }).home ? 0.7 : 0.45)}
          ringsData={target ? [target] : []}
          ringColor={() => "#f59e0b"}
          ringMaxRadius={5}
          ringPropagationSpeed={3}
          ringRepeatPeriod={700}
          onGlobeReady={onReady}
        />
      )}
    </div>
  );
}
