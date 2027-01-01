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
    // URL hash takes priority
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
  const future = useRef<AppState[]>([]);

  const pushHistory = useCallback((prev: AppState) => {
    history.current = [...history.current.slice(-29), structuredClone(prev)];
    future.current = [];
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

  // Cmd+K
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
    future.current.push(structuredClone(state));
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

  const kpis = useMemo(
    () => aggregateSubjects(state.subjects),
    [state.subjects]
  );
  const safety = useMemo(
    () => semesterSafetyIndex(state.subjects),
    [state.subjects]
  );

  const addSubject = () => {
    const name = prompt("Subject name");
    if (!name?.trim()) return;
    const id = "s" + Date.now();
    setSubjects((subs) => [
      ...subs,
      {
        id,
        name: name.trim().slice(0, 48),
        attended: 0,
        total: 0,
        target: 75,
        weight: 1,
      },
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
    if (activeId === id) {
      setActiveId(state.subjects.find((s) => s.id !== id)?.id ?? "");
    }
    showToast("Subject removed");
  };

  const renameSubject = (id: string) => {
    const s = state.subjects.find((x) => x.id === id);
    if (!s) return;
    const name = prompt("Rename subject", s.name);
    if (!name?.trim()) return;
    setSubjects((subs) =>
      subs.map((x) =>
        x.id === id ? { ...x, name: name.trim().slice(0, 48) } : x
      )
    );
  };

  const shareSnapshot = () => {
    const payload = btoa(JSON.stringify({ subjects: state.subjects }));
    const url = `${window.location.origin}${window.location.pathname}#s=${payload}`;
    navigator.clipboard.writeText(url);
    showToast("Share link copied");
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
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
      } catch (e: any) {
        showToast("Import failed");
      }
    };
    input.click();
  };

  // Simple SVG bar chart
  const maxPct = 100;
  const chartW = 320;
  const chartH = 120;
  const barW = Math.max(12, (chartW - 20) / Math.max(1, state.subjects.length) - 8);

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted text-sm">
        Loading telemetry…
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
      label: "+1 Attended (active)",
      action: () => {
        updateActive({
          attended: active.attended + 1,
          total: active.total + 1,
        });
        setPaletteOpen(false);
        showToast("+1 Attended");
      },
    },
    {
      id: "bunk",
      label: "+1 Bunked (active)",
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
      label: "Undo last change",
      action: () => {
        undo();
        setPaletteOpen(false);
      },
    },
  ].filter((i) =>
    i.label.toLowerCase().includes(paletteQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen grid-bg">
      {/* Top nav */}
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-semibold tracking-tight text-fg">BunkCalc</span>
            <span className="hidden sm:inline text-[11px] text-muted border border-line rounded-full px-2 py-0.5">
              Academic Telemetry
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 border border-line rounded-full px-2.5 py-1 text-xs">
              <span className="text-muted">Safety</span>
              <span className="font-medium tabular-nums">{safety}</span>
            </div>
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:flex items-center gap-2 border border-line rounded-lg px-2.5 py-1.5 text-xs text-muted hover:border-zinc-600"
            >
              <span>⌘K</span>
              <span className="text-zinc-600">Command</span>
            </button>
            <button
              onClick={shareSnapshot}
              className="border border-line rounded-lg px-2.5 py-1.5 text-xs text-muted hover:border-zinc-600"
            >
              Share
            </button>
            <button
              onClick={exportJson}
              className="border border-line rounded-lg px-2.5 py-1.5 text-xs text-muted hover:border-zinc-600"
            >
              Export
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 pb-20">
        {/* KPI row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {[
            { label: "Overall Attendance", value: `${kpis.overall.toFixed(1)}%` },
            { label: "Safe Bunks Left", value: String(kpis.totalSafeBunks) },
            { label: "Subjects at Risk", value: String(kpis.atRisk) },
            { label: "Projected Avg", value: `${kpis.projected.toFixed(1)}%` },
          ].map((k) => (
            <div
              key={k.label}
              className="border border-line bg-card rounded-xl p-4"
            >
              <div className="text-[11px] uppercase tracking-wider text-muted mb-1">
                {k.label}
              </div>
              <div className="text-2xl font-semibold tracking-tight tabular-nums">
                {k.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-5 gap-4">
          {/* Left: subject list + chart */}
          <div className="lg:col-span-2 space-y-4">
            <div className="border border-line bg-card rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium">Subjects</span>
                <button
                  onClick={addSubject}
                  className="text-xs border border-line rounded-md px-2 py-1 text-muted hover:border-zinc-600"
                >
                  + Add
                </button>
              </div>
              <div className="space-y-1">
                {state.subjects.map((s) => {
                  const r = calcAttendance(
                    s.attended * s.weight,
                    s.total * s.weight,
                    s.target
                  );
                  const pct = r.current;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setActiveId(s.id)}
                      className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer border ${
                        s.id === activeId
                          ? "border-accent bg-zinc-900"
                          : "border-transparent hover:bg-zinc-900/60"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm truncate">{s.name}</div>
                        <div className="text-[11px] text-muted tabular-nums">
                          {s.attended}/{s.total}
                          {s.weight !== 1 ? ` · ×${s.weight}` : ""}
                        </div>
                      </div>
                      <div className="text-sm tabular-nums text-muted">
                        {pct === null ? "—" : `${pct.toFixed(0)}%`}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          renameSubject(s.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 text-[10px] text-muted"
                      >
                        ✎
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSubject(s.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 text-[10px] text-muted"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bar chart */}
            <div className="border border-line bg-card rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-muted mb-3">
                Subject comparison
              </div>
              <svg width="100%" viewBox={`0 0 ${chartW} ${chartH + 24}`} className="overflow-visible">
                {/* 75% line */}
                <line
                  x1={0}
                  y1={chartH - (75 / maxPct) * chartH}
                  x2={chartW}
                  y2={chartH - (75 / maxPct) * chartH}
                  stroke="#52525b"
                  strokeDasharray="4 3"
                  strokeWidth={1}
                />
                {state.subjects.map((s, i) => {
                  const r = calcAttendance(
                    s.attended * s.weight,
                    s.total * s.weight,
                    s.target
                  );
                  const pct = r.current ?? 0;
                  const h = (Math.min(100, pct) / maxPct) * chartH;
                  const x = 10 + i * (barW + 8);
                  return (
                    <g key={s.id}>
                      <rect
                        x={x}
                        y={chartH - h}
                        width={barW}
                        height={h}
                        fill={s.id === activeId ? "#fafafa" : "#3f3f46"}
                        rx={2}
                      />
                      <text
                        x={x + barW / 2}
                        y={chartH + 14}
                        textAnchor="middle"
                        fill="#71717a"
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

          {/* Right: active subject detail */}
          <div className="lg:col-span-3 border border-line bg-card rounded-xl p-5">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">
                  {active.name}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Weight ×{active.weight} · Target {active.target}%
                </p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-semibold tracking-tight tabular-nums">
                  {result.current === null
                    ? "—"
                    : `${result.current.toFixed(1)}%`}
                </div>
                <p className="text-xs text-muted mt-1 max-w-[200px]">
                  {result.message}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div>
                <label className="block text-[11px] text-muted mb-1">Attended</label>
                <input
                  type="number"
                  min={0}
                  value={active.attended}
                  onChange={(e) =>
                    updateActive({
                      attended: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-bg border border-line text-sm focus:outline-none focus:border-zinc-600"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Total</label>
                <input
                  type="number"
                  min={0}
                  value={active.total}
                  onChange={(e) =>
                    updateActive({
                      total: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-bg border border-line text-sm focus:outline-none focus:border-zinc-600"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Target %</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={active.target}
                  onChange={(e) =>
                    updateActive({
                      target: Math.min(
                        100,
                        Math.max(1, Number(e.target.value) || 75)
                      ),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-bg border border-line text-sm focus:outline-none focus:border-zinc-600"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Weight</label>
                <input
                  type="number"
                  min={0.5}
                  max={5}
                  step={0.5}
                  value={active.weight}
                  onChange={(e) =>
                    updateActive({
                      weight: Math.max(
                        0.1,
                        Math.min(5, Number(e.target.value) || 1)
                      ),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-bg border border-line text-sm focus:outline-none focus:border-zinc-600"
                />
              </div>
            </div>

            <div className="flex gap-2 mb-5">
              <button
                onClick={() => {
                  updateActive({
                    attended: active.attended + 1,
                    total: active.total + 1,
                  });
                  showToast("+1 Attended");
                }}
                className="flex-1 py-2.5 rounded-lg border border-line text-sm hover:border-zinc-600 transition"
              >
                +1 Attended
              </button>
              <button
                onClick={() => {
                  updateActive({ total: active.total + 1 });
                  showToast("+1 Bunked");
                }}
                className="flex-1 py-2.5 rounded-lg border border-line text-sm hover:border-zinc-600 transition"
              >
                +1 Bunked
              </button>
              <button
                onClick={undo}
                className="px-3 py-2.5 rounded-lg border border-line text-sm text-muted hover:border-zinc-600"
              >
                Undo
              </button>
            </div>

            {/* Simulator */}
            <div className="border-t border-line pt-4">
              <div className="text-[11px] uppercase tracking-wider text-muted mb-3">
                What-if trajectory
              </div>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted w-16">Attend</span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={simAttend}
                    onChange={(e) => setSimAttend(Number(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-xs tabular-nums w-5 text-right">
                    {simAttend}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted w-16">Bunk</span>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    value={simBunk}
                    onChange={(e) => setSimBunk(Number(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-xs tabular-nums w-5 text-right">
                    {simBunk}
                  </span>
                </div>
              </div>
              {simResult && (
                <p className="mt-3 text-sm text-muted">
                  After that →{" "}
                  {simResult.current === null
                    ? "—"
                    : `${simResult.current.toFixed(1)}%`}{" "}
                  · {simResult.message}
                </p>
              )}
            </div>

            <div className="flex gap-2 mt-5 pt-4 border-t border-line">
              <button
                onClick={importJson}
                className="flex-1 py-2 rounded-lg border border-line text-xs text-muted hover:border-zinc-600"
              >
                Import JSON
              </button>
              <button
                onClick={() => {
                  if (confirm("Reset this subject?")) {
                    updateActive({
                      attended: 0,
                      total: 0,
                      target: 75,
                      weight: 1,
                    });
                  }
                }}
                className="flex-1 py-2 rounded-lg border border-line text-xs text-muted hover:border-zinc-600"
              >
                Reset Subject
              </button>
            </div>
          </div>
        </div>

        <footer className="mt-10 text-center text-[11px] text-muted">
          100% local · zero backend · data never leaves your browser · MIT
        </footer>
      </main>

      {/* Command palette */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-[15vh] px-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-md border border-line bg-card rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              placeholder="Type a command…"
              className="w-full px-4 py-3 bg-transparent border-b border-line text-sm focus:outline-none"
            />
            <div className="max-h-64 overflow-y-auto py-1">
              {paletteItems.length === 0 && (
                <div className="px-4 py-3 text-sm text-muted">No matches</div>
              )}
              {paletteItems.map((item) => (
                <button
                  key={item.id}
                  onClick={item.action}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-zinc-900 transition"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 border border-line bg-card px-4 py-2 rounded-lg text-sm shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
