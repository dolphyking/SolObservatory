"use client";

import { useEffect, useMemo, useState } from "react";

/* =========================
   TYPES & HELPERS
========================= */

type TelemetryStatus = "LIVE" | "STALE" | "OFFLINE";

interface InstrumentState<T> {
  data: T | null;
  status: TelemetryStatus;
  source: string;
  timestamp: number;
}

// Muted theme-aware color logic
function getStatusColor(type: "score" | "cloud" | "kp" | "moon", value: number): string {
  if (type === "score") 
    return value >= 75 ? "border-purple-500/50 bg-purple-900/10 text-purple-200" : "border-orange-500/50 bg-orange-900/10 text-orange-200";
  
  if (type === "cloud") 
    return value <= 3 ? "border-indigo-500/30" : value <= 6 ? "border-slate-500/30" : "border-orange-500/30";
  
  if (type === "kp") 
    return value <= 2 ? "border-teal-500/30" : value <= 4 ? "border-amber-500/30" : "border-orange-500/30";
  
  if (type === "moon")
    return value <= 25 ? "border-purple-500/30" : value <= 50 ? "border-indigo-500/30" : "border-slate-500/30";
    
  return "border-slate-700";
}

/* =========================
   API FETCHERS
========================= */

async function proxyFetch(url: string) {
  const res = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error(`Proxy failed: ${res.status}`);
  return res;
}

async function fetchWeather(): Promise<InstrumentState<any>> {
  try {
    const res = await proxyFetch("https://www.7timer.info/bin/astro.php?lon=-119.27&lat=50.27&ac=0&unit=metric&output=json");
    const json = await res.json();
    const d = json?.dataseries?.[0];
    return { data: d ?? null, status: d ? "LIVE" : "OFFLINE", source: "7Timer", timestamp: Date.now() };
  } catch {
    return { data: null, status: "OFFLINE", source: "7Timer", timestamp: Date.now() };
  }
}

async function fetchKP(): Promise<InstrumentState<number>> {
  try {
    const res = await fetch(`/api/proxy?url=${encodeURIComponent("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json")}`);
    const json = await res.json();
    const lastEntry = json?.[json.length - 1];
    const kp = typeof lastEntry?.Kp === 'number' ? Number(lastEntry.Kp.toFixed(1)) : null;
    return { data: kp, status: kp !== null ? "LIVE" : "OFFLINE", source: "NOAA SWPC", timestamp: Date.now() };
  } catch {
    return { data: null, status: "OFFLINE", source: "NOAA SWPC", timestamp: Date.now() };
  }
}

function moonPhase() {
  const now = new Date();
  const synodic = 29.53058867;
  const newMoon = new Date("2000-01-06T18:14:00Z");
  const days = (now.getTime() - newMoon.getTime()) / 86400000;
  const phase = ((days % synodic) + synodic) % synodic;
  const illumination = (1 - Math.cos((2 * Math.PI * phase) / synodic)) / 2;
  const pct = Math.round(illumination * 100);
  let name = pct < 5 ? "NEW MOON" : pct < 45 ? "CRESCENT" : pct < 55 ? "FIRST QUARTER" : pct < 85 ? "GIBBOUS" : "FULL MOON";
  return { pct, name };
}

/* =========================
   UI COMPONENTS
========================= */

function Card({ label, value, sub, colorClass = "border-slate-700" }: { label: string, value: string | number, sub?: string, colorClass?: string }) {
  return (
    <div className={`border-2 rounded-md p-4 transition-colors ${colorClass}`}>
      <div className="text-xs opacity-60 uppercase tracking-wider">{label}</div>
      <div className="text-2xl font-bold my-1">{value}</div>
      <div className="text-xs opacity-60">{sub}</div>
    </div>
  );
}

export default function ObservatoryTelemetryPanel() {
  const [weather, setWeather] = useState<any>(null);
  const [kp, setKp] = useState<number | null>(null);
  const [moon, setMoon] = useState({ pct: 0, name: "..." });

  useEffect(() => {
    const run = async () => {
      const [w, k] = await Promise.all([fetchWeather(), fetchKP()]);
      setWeather(w.data);
      setKp(k.data);
    };
    run();
    setMoon(moonPhase());
    const t = setInterval(run, 300000);
    return () => clearInterval(t);
  }, []);

  const result = useMemo(() => {
    const cloudIndex = weather?.cloudcover ?? 9;
    const cloudScore = 100 - (cloudIndex / 9) * 100;
    const kpScore = kp === null ? 0 : kp <= 2 ? 100 : kp <= 4 ? 60 : 20;
    const moonScore = 100 - moon.pct;
    const score = Math.round(cloudScore * 0.6 + kpScore * 0.25 + moonScore * 0.15);
    return { score, status: score >= 75 ? "GO" : "NO-GO" };
  }, [weather, kp, moon.pct]);

  return (
    <section className="p-6 grid grid-cols-2 gap-4 bg-slate-900 text-slate-100 rounded-xl">
      <Card
        label="IMAGING DECISION"
        value={result.status}
        sub={`Score ${result.score}/100`}
        colorClass={getStatusColor("score", result.score)}
      />
      <Card
        label="CLOUD COVER"
        value={weather ? `${weather.cloudcover}/9` : "ERR"}
        sub="7Timer"
        colorClass={weather ? getStatusColor("cloud", weather.cloudcover) : ""}
      />
      <Card
        label="KP INDEX"
        value={kp !== null ? kp.toFixed(1) : "ERR"}
        sub="NOAA SWPC"
        colorClass={kp !== null ? getStatusColor("kp", kp) : ""}
      />
      <Card
        label="MOON PHASE"
        value={`${moon.pct}%`}
        sub={moon.name}
        colorClass={getStatusColor("moon", moon.pct)}
      />
    </section>
  );
}