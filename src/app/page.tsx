"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calcAttendance,
  simulate,
  aggregateSubjects,
  semesterSafetyIndex,
} from "@/lib/attendance-engine";

type Subject = {
  id: string;
  name: string;
  attended: number;
  total: number;
  target: number;
  weight: number;
};

type AppState = {
  version: 2;
  subjects: Subject[];
};

const STORAGE_KEY = "bunkcalc_v2";

const DEFAULT_SUBJECTS: Subject[] = [
  { id: "cs", name: "Computer Science", attended: 18, total: 24, target: 75, weight: 1 },
  { id: "math", name: "Mathematics", attended: 20, total: 28, target: 75, weight: 1 },
  { id: "phy", name: "Physics Lab", attended: 8, total: 12, target: 75, weight: 2 },
  { id: "eng", name: "English", attended: 14, total: 20, target: 75, weight: 1 },
];

function sanitizeSubjects(raw: unknown[]): Subject[] {
  return raw
    .filter((s: any) => s && typeof s.id === "string" && typeof s.name === "string")
    .map((s: any) => ({
      id: String(s.id).slice(0, 64),
      name: String(s.name).slice(0, 48),
      attended: Math.max(0, Number(s.attended) || 0),
      total: Math.max(0, Number(s.total) || 0),
      target: Math.min(100, Math.max(1, Number(s.target) || 75)),
      weight: Math.max(0.1, Math.min(5, Number(s.weight) || 1)),
    }));
}

function loadState(): AppState {
  if (typeof window === "undefined") {
    return { version: 2, subjects: DEFAULT_SUBJECTS };
  }
  try {
    const hash = window.location.hash.slice(1);
    if (hash.startsWith("s=")) {
      const decoded = JSON.parse(atob(hash.slice(2)));
      const subjects = sanitizeSubjects(decoded.subjects || []);
      if (subjects.length) return { version: 2, subjects };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 2, subjects: structuredClone(DEFAULT_SUBJECTS) };
    const parsed = JSON.parse(raw);
    const subjects = sanitizeSubjects(parsed.subjects || []);
    if (!subjects.length) throw new Error("empty");
    return { version: 2, subjects };
  } catch {
    return { version: 2, subjects: structuredClone(DEFAULT_SUBJECTS) };
  }
}

export default function Home() {
  const [state, setState] = useState<AppState>({ version: 2, subjects: DEFAULT_SUBJECTS });
  const [activeId, setActiveId] = useState("cs");
  const [simAttend, setSimAttend] = useState(0);
  const [simBunk, setSimBunk] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const history = useRef<AppState[]>([]);

  const pushHistory = useCallback((prev: AppState) => {
    history.current = [...history.current.slice(-29), structuredClone(prev)];
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => {
    const s = loadState();
    setState(s);
    setActiveId(s.subjects[0]?.id ?? "cs");
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, hydrated]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setPaletteQuery("");
      }
      if (e.key === "Escape") setPaletteOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const active = state.subjects.find((s) => s.id === activeId) ?? state.subjects[0];

  const setSubjects = (updater: (prev: Subject[]) => Subject[]) => {
    setState((prev) => {
      pushHistory(prev);
      return { ...prev, subjects: updater(prev.subjects) };
    });
  };

  const updateActive = (patch: Partial<Subject>) => {
    setSubjects((subs) =>
      subs.map((s) => (s.id === activeId ? { ...s, ...patch } : s))
    );
  };

  const undo = () => {
    if (history.current.length === 0) return;
    const prev = history.current.pop()!;
    setState(prev);
    showToast("Undone");
  };

  const result = calcAttendance(
    active.attended * active.weight,
    active.total * active.weight,
    active.target
  );
  const simResult =
    simAttend || simBunk
      ? simulate(
          active.attended * active.weight,
          active.total * active.weight,
          active.target,
          simAttend * active.weight,
          simBunk * active.weight
        )
      : null;

  const kpis = useMemo(() => aggregateSubjects(state.subjects), [state.subjects]);
  const safety = useMemo(() => semesterSafetyIndex(state.subjects), [state.subjects]);

  const addSubject = () => {
    const name = prompt("Subject name");
    if (!name?.trim()) return;
    const id = "s" + Date.now();
    setSubjects((subs) => [
      ...subs,
      { id, name: name.trim().slice(0, 48), attended: 0, total: 0, target: 75, weight: 1 },
    ]);
    setActiveId(id);
    showToast(`Added ${name.trim()}`);
  };

  const deleteSubject = (id: string) => {
    if (state.subjects.length <= 1) {
      showToast("Keep at least one subject");
      return;
    }
    setSubjects((subs) => subs.filter((s) => s.id !== id));
    if (activeId === id) setActiveId(state.subjects.find((s) => s.id !== id)?.id ?? "");
    showToast("Subject removed");
  };

  const renameSubject = (id: string) => {
    const s = state.subjects.find((x) => x.id === id);
    if (!s) return;
    const name = prompt("Rename subject", s.name);
    if (!name?.trim()) return;
    setSubjects((subs) =>
      subs.map((x) => (x.id === id ? { ...x, name: name.trim().slice(0, 48) } : x))
    );
  };

  const shareSnapshot = () => {
    const payload = btoa(JSON.stringify({ subjects: state.subjects }));
    const url = `${window.location.origin}${window.location.pathname}#s=${payload}`;
    navigator.clipboard.writeText(url);
    showToast("Share link copied");
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bunkcalc-backup.json";
    a.click();
    showToast("Exported");
  };

  const importJson = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async () => {
      try {
        const text = await input.files?.[0]?.text();
        if (!text) return;
        const data = JSON.parse(text);
        const subjects = sanitizeSubjects(data.subjects || []);
        if (!subjects.length) throw new Error("No valid subjects");
        setState((prev) => {
          pushHistory(prev);
          return { version: 2, subjects };
        });
        setActiveId(subjects[0].id);
        showToast("Imported");
      } catch {
        showToast("Import failed");
      }
    };
    input.click();
  };

  const chartH = 140;
  const chartW = 360;
  const gap = 14;
  const barW = Math.max(28, (chartW - 40) / Math.max(1, state.subjects.length) - gap);

  if (!hydrated) {
    return (
      <div className="min-h-screen ambient flex items-center justify-center text-white/40 text-sm tracking-wide">
        Loading…
      </div>
    );
  }

  const paletteItems = [
    ...state.subjects.map((s) => ({
      id: s.id,
      label: `Switch to ${s.name}`,
      action: () => {
        setActiveId(s.id);
        setPaletteOpen(false);
      },
    })),
    {
      id: "attend",
      label: "+1 Attended",
      action: () => {
        updateActive({ attended: active.attended + 1, total: active.total + 1 });
        setPaletteOpen(false);
        showToast("+1 Attended");
      },
    },
    {
      id: "bunk",
      label: "+1 Bunked",
      action: () => {
        updateActive({ total: active.total + 1 });
        setPaletteOpen(false);
        showToast("+1 Bunked");
      },
    },
    {
      id: "export",
      label: "Export JSON",
      action: () => {
        exportJson();
        setPaletteOpen(false);
      },
    },
    {
      id: "share",
      label: "Copy share link",
      action: () => {
        shareSnapshot();
        setPaletteOpen(false);
      },
    },
    {
      id: "undo",
      label: "Undo",
      action: () => {
        undo();
        setPaletteOpen(false);
      },
    },
  ].filter((i) => i.label.toLowerCase().includes(paletteQuery.toLowerCase()));

  const pct = result.current;
  const fillPct = pct === null ? 0 : Math.min(100, pct);

  return (
    <div className="min-h-screen ambient">
      {/* Floating pill nav */}
      <div className="sticky top-0 z-40 flex justify-center pt-4 px-4">
        <nav className="frost-strong rounded-full px-2 py-1.5 flex items-center gap-1 shadow-[0_8px_40px_rgba(0,0,0,0.45)]">
          <span className="px-3 text-[13px] font-semibold tracking-tight">BunkCalc</span>
          <div className="h-4 w-px bg-white/10" />
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] text-[11px]">
            <span className="text-white/40">Safety</span>
            <span className="font-medium tabular-nums tracking-tight">{safety}</span>
          </div>
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] text-white/50 hover:bg-white/[0.06] transition"
          >
            <span className="font-medium text-white/70">⌘K</span>
          </button>
          <button
            onClick={shareSnapshot}
            className="px-2.5 py-1 rounded-full text-[11px] text-white/50 hover:bg-white/[0.06] transition"
          >
            Share
          </button>
          <button
            onClick={exportJson}
            className="px-2.5 py-1 rounded-full text-[11px] text-white/50 hover:bg-white/[0.06] transition"
          >
            Export
          </button>
        </nav>
      </div>

      <main className="mx-auto max-w-5xl px-4 pt-8 pb-24">
        {/* KPI tiles */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          {[
            { label: "Overall", value: `${kpis.overall.toFixed(1)}%`, sub: "across subjects" },
            { label: "Safe bunks", value: String(kpis.totalSafeBunks), sub: "remaining" },
            { label: "At risk", value: String(kpis.atRisk), sub: "subjects" },
            { label: "Projected", value: `${kpis.projected.toFixed(1)}%`, sub: "semester avg" },
          ].map((k) => (
            <div key={k.label} className="frost rounded-3xl p-4 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
              <div className="text-[10px] uppercase tracking-[0.14em] text-white/35 mb-2">
                {k.label}
              </div>
              <div className="text-[28px] font-semibold tracking-[-0.04em] tabular-nums leading-none">
                {k.value}
              </div>
              <div className="text-[11px] text-white/30 mt-1.5">{k.sub}</div>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-12 gap-4">
          {/* Subject rail */}
          <div className="lg:col-span-4 space-y-4">
            <div className="frost rounded-3xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase tracking-[0.12em] text-white/35">
                  Subjects
                </span>
                <button
                  onClick={addSubject}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white/[0.06] text-white/60 hover:bg-white/[0.1] transition"
                >
                  + Add
                </button>
              </div>
              <div className="space-y-1">
                {state.subjects.map((s) => {
                  const r = calcAttendance(s.attended * s.weight, s.total * s.weight, s.target);
                  const p = r.current;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setActiveId(s.id)}
                      className={`w-full group flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-left transition ${
                        s.id === activeId
                          ? "bg-white text-[#050506]"
                          : "hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className={`text-[13px] font-medium truncate ${
                          s.id === activeId ? "text-[#050506]" : ""
                        }`}>
                          {s.name}
                        </div>
                        <div
                          className={`text-[10px] tabular-nums mt-0.5 ${
                            s.id === activeId ? "text-[#050506]/60" : "text-white/30"
                          }`}
                        >
                          {s.attended}/{s.total}
                          {s.weight !== 1 ? ` · ×${s.weight} LAB` : ""}
                        </div>
                      </div>
                      <div
                        className={`text-[13px] font-semibold tabular-nums tracking-tight ${
                          s.id === activeId ? "text-[#050506]" : "text-white/50"
                        }`}
                      >
                        {p === null ? "—" : `${p.toFixed(0)}%`}
                      </div>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          renameSubject(s.id);
                        }}
                        className={`text-[10px] opacity-0 group-hover:opacity-60 cursor-pointer ${
                          s.id === activeId ? "text-[#050506]" : "text-white"
                        }`}
                      >
                        ✎
                      </span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSubject(s.id);
                        }}
                        className={`text-[10px] opacity-0 group-hover:opacity-60 cursor-pointer ${
                          s.id === activeId ? "text-[#050506]" : "text-white"
                        }`}
                      >
                        ×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Capsule chart */}
            <div className="frost rounded-3xl p-5">
              <div className="text-[10px] uppercase tracking-[0.12em] text-white/35 mb-4">
                Comparison
              </div>
              <svg width="100%" viewBox={`0 0 ${chartW} ${chartH + 28}`} className="overflow-visible">
                <line
                  x1={0}
                  y1={chartH - (75 / 100) * chartH}
                  x2={chartW}
                  y2={chartH - (75 / 100) * chartH}
                  stroke="rgba(255,255,255,0.2)"
                  strokeDasharray="5 4"
                  strokeWidth={1}
                />
                {state.subjects.map((s, i) => {
                  const r = calcAttendance(s.attended * s.weight, s.total * s.weight, s.target);
                  const p = Math.min(100, r.current ?? 0);
                  const h = (p / 100) * chartH;
                  const x = 16 + i * (barW + gap);
                  const active = s.id === activeId;
                  return (
                    <g key={s.id}>
                      {/* track */}
                      <rect
                        x={x}
                        y={0}
                        width={barW}
                        height={chartH}
                        rx={barW / 2}
                        fill="rgba(255,255,255,0.04)"
                      />
                      {/* fill capsule */}
                      <rect
                        x={x}
                        y={chartH - h}
                        width={barW}
                        height={Math.max(barW, h)}
                        rx={barW / 2}
                        fill={active ? "#fafafa" : "rgba(255,255,255,0.22)"}
                      />
                      <text
                        x={x + barW / 2}
                        y={chartH - h - 8}
                        textAnchor="middle"
                        fill={active ? "#fafafa" : "rgba(255,255,255,0.45)"}
                        fontSize={10}
                        fontWeight={600}
                      >
                        {p.toFixed(0)}
                      </text>
                      <text
                        x={x + barW / 2}
                        y={chartH + 18}
                        textAnchor="middle"
                        fill="rgba(255,255,255,0.3)"
                        fontSize={9}
                      >
                        {s.name.slice(0, 4)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Active stage */}
          <div className="lg:col-span-8 frost rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
              <div>
                <div className="text-[10px] uppercase tracking-[0.14em] text-white/35 mb-1">
                  Active subject
                </div>
                <h2 className="text-xl font-semibold tracking-tight">{active.name}</h2>
                <p className="text-[12px] text-white/35 mt-1">
                  ×{active.weight} weight · target {active.target}%
                </p>
              </div>
              <div className="sm:text-right">
                <div className="text-[52px] sm:text-[64px] font-semibold tracking-[-0.04em] tabular-nums leading-none">
                  {pct === null ? "—" : `${pct.toFixed(1)}%`}
                </div>
                <p className="text-[12px] text-white/40 mt-2 max-w-[240px] sm:ml-auto">
                  {result.message}
                </p>
              </div>
            </div>

            {/* Segmented threshold bar */}
            <div className="mb-8">
              <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden relative">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white transition-all duration-300"
                  style={{ width: `${fillPct}%` }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-white/40"
                  style={{ left: `${active.target}%` }}
                />
              </div>
              <div className="flex justify-between mt-1.5 text-[10px] text-white/25 tabular-nums">
                <span>0%</span>
                <span>Target {active.target}%</span>
                <span>100%</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              {[
                { key: "attended", label: "Attended", val: active.attended, min: 0 },
                { key: "total", label: "Total", val: active.total, min: 0 },
                { key: "target", label: "Target %", val: active.target, min: 1 },
                { key: "weight", label: "Weight", val: active.weight, min: 0.5 },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-[10px] uppercase tracking-[0.1em] text-white/30 mb-1.5">
                    {f.label}
                  </label>
                  <input
                    type="number"
                    min={f.min}
                    step={f.key === "weight" ? 0.5 : 1}
                    value={f.val}
                    onChange={(e) => {
                      const n = Number(e.target.value) || 0;
                      if (f.key === "attended") updateActive({ attended: Math.max(0, n) });
                      if (f.key === "total") updateActive({ total: Math.max(0, n) });
                      if (f.key === "target")
                        updateActive({ target: Math.min(100, Math.max(1, n)) });
                      if (f.key === "weight")
                        updateActive({ weight: Math.max(0.1, Math.min(5, n)) });
                    }}
                    className="w-full px-3 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-sm focus:outline-none focus:border-white/20 transition"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 mb-8">
              <button
                onClick={() => {
                  updateActive({ attended: active.attended + 1, total: active.total + 1 });
                  showToast("+1 Attended");
                }}
                className="px-5 py-2.5 rounded-full bg-white text-[#050506] text-[13px] font-medium hover:bg-white/90 transition"
              >
                +1 Attended
              </button>
              <button
                onClick={() => {
                  updateActive({ total: active.total + 1 });
                  showToast("+1 Bunked");
                }}
                className="px-5 py-2.5 rounded-full bg-white/[0.06] border border-white/[0.1] text-[13px] font-medium hover:bg-white/[0.1] transition"
              >
                +1 Bunked
              </button>
              <button
                onClick={undo}
                className="px-4 py-2.5 rounded-full text-[13px] text-white/40 hover:text-white/70 transition"
              >
                Undo
              </button>
            </div>

            <div className="border-t border-white/[0.06] pt-6">
              <div className="text-[10px] uppercase tracking-[0.12em] text-white/30 mb-4">
                What-if
              </div>
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <span className="text-[12px] text-white/40 w-14">Attend</span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={simAttend}
                    onChange={(e) => setSimAttend(Number(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-[12px] tabular-nums w-5 text-right text-white/50">
                    {simAttend}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-[12px] text-white/40 w-14">Bunk</span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={simBunk}
                    onChange={(e) => setSimBunk(Number(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-[12px] tabular-nums w-5 text-right text-white/50">
                    {simBunk}
                  </span>
                </div>
              </div>
              {simResult && (
                <p className="mt-4 text-[13px] text-white/45">
                  After →{" "}
                  {simResult.current === null ? "—" : `${simResult.current.toFixed(1)}%`} ·{" "}
                  {simResult.message}
                </p>
              )}
            </div>

            <div className="flex gap-2 mt-8 pt-4 border-t border-white/[0.06]">
              <button
                onClick={importJson}
                className="flex-1 py-2 rounded-full text-[11px] text-white/35 hover:text-white/60 transition"
              >
                Import
              </button>
              <button
                onClick={() => {
                  if (confirm("Reset this subject?"))
                    updateActive({ attended: 0, total: 0, target: 75, weight: 1 });
                }}
                className="flex-1 py-2 rounded-full text-[11px] text-white/35 hover:text-white/60 transition"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        <p className="mt-12 text-center text-[11px] text-white/20 tracking-wide">
          Local-first · zero backend · MIT
        </p>
      </main>

      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[18vh] px-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-md frost-strong rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              placeholder="Type a command…"
              className="w-full px-5 py-4 bg-transparent border-b border-white/[0.06] text-sm focus:outline-none placeholder:text-white/25"
            />
            <div className="max-h-64 overflow-y-auto py-2">
              {paletteItems.length === 0 && (
                <div className="px-5 py-3 text-sm text-white/30">No matches</div>
              )}
              {paletteItems.map((item) => (
                <button
                  key={item.id}
                  onClick={item.action}
                  className="w-full text-left px-5 py-2.5 text-sm text-white/70 hover:bg-white/[0.05] transition"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 frost-strong px-5 py-2.5 rounded-full text-[13px] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
