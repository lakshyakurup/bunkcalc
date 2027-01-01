"use client";

import { useCallback, useEffect, useState } from "react";
import { calcAttendance, simulate } from "@/lib/attendance-engine";

type Subject = {
  id: string;
  name: string;
  attended: number;
  total: number;
  target: number;
};

type AppState = {
  version: 1;
  subjects: Subject[];
};

const STORAGE_KEY = "bunkcalc_v1";

const DEFAULT_SUBJECTS: Subject[] = [
  { id: "cs", name: "CS", attended: 18, total: 24, target: 75 },
  { id: "math", name: "Maths", attended: 20, total: 28, target: 75 },
  { id: "phy", name: "Physics", attended: 15, total: 22, target: 75 },
];

function loadState(): AppState {
  if (typeof window === "undefined") {
    return { version: 1, subjects: DEFAULT_SUBJECTS };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1, subjects: structuredClone(DEFAULT_SUBJECTS) };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.subjects)) throw new Error("bad schema");
    // Basic sanitization
    const subjects = parsed.subjects
      .filter((s: any) => s && typeof s.id === "string" && typeof s.name === "string")
      .map((s: any) => ({
        id: String(s.id).slice(0, 64),
        name: String(s.name).slice(0, 40),
        attended: Math.max(0, Number(s.attended) || 0),
        total: Math.max(0, Number(s.total) || 0),
        target: Math.min(100, Math.max(1, Number(s.target) || 75)),
      }));
    if (subjects.length === 0) throw new Error("empty");
    return { version: 1, subjects };
  } catch {
    return { version: 1, subjects: structuredClone(DEFAULT_SUBJECTS) };
  }
}

export default function Home() {
  const [state, setState] = useState<AppState>({ version: 1, subjects: DEFAULT_SUBJECTS });
  const [activeId, setActiveId] = useState("cs");
  const [simAttend, setSimAttend] = useState(0);
  const [simBunk, setSimBunk] = useState(0);
  const [hydrated, setHydrated] = useState(false);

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

  const active = state.subjects.find((s) => s.id === activeId) ?? state.subjects[0];

  const updateActive = useCallback(
    (patch: Partial<Subject>) => {
      setState((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) =>
          s.id === activeId ? { ...s, ...patch } : s
        ),
      }));
    },
    [activeId]
  );

  const result = calcAttendance(active.attended, active.total, active.target);
  const simResult =
    simAttend || simBunk
      ? simulate(active.attended, active.total, active.target, simAttend, simBunk)
      : null;

  const addSubject = () => {
    const name = prompt("Subject name");
    if (!name?.trim()) return;
    const id = "s" + Date.now();
    setState((prev) => ({
      ...prev,
      subjects: [
        ...prev.subjects,
        { id, name: name.trim().slice(0, 40), attended: 0, total: 0, target: 75 },
      ],
    }));
    setActiveId(id);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bunkcalc-backup.json";
    a.click();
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
        if (!data.subjects || !Array.isArray(data.subjects)) {
          throw new Error("Invalid file");
        }
        const subjects = data.subjects
          .filter((s: any) => s && s.id && s.name)
          .map((s: any) => ({
            id: String(s.id).slice(0, 64),
            name: String(s.name).slice(0, 40),
            attended: Math.max(0, Number(s.attended) || 0),
            total: Math.max(0, Number(s.total) || 0),
            target: Math.min(100, Math.max(1, Number(s.target) || 75)),
          }));
        if (subjects.length === 0) throw new Error("No valid subjects");
        setState({ version: 1, subjects });
        setActiveId(subjects[0].id);
      } catch (e: any) {
        alert("Import failed: " + (e.message || "unknown"));
      }
    };
    input.click();
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted text-sm">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-8 pb-16">
      <div className="mx-auto max-w-md">
        <header className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight">BunkCalc</h1>
          <p className="text-sm text-muted mt-0.5">
            Know exactly how many classes you can skip
          </p>
        </header>

        {/* Subject tabs */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {state.subjects.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveId(s.id)}
              className={`px-3 py-1.5 rounded-full text-sm border transition ${
                s.id === activeId
                  ? "bg-card border-accent text-fg"
                  : "border-line text-muted hover:border-muted"
              }`}
            >
              {s.name}
            </button>
          ))}
          <button
            onClick={addSubject}
            className="px-3 py-1.5 rounded-full text-sm border border-dashed border-line text-muted hover:border-muted"
          >
            +
          </button>
        </div>

        <div className="bg-card border border-line rounded-2xl p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted mb-1.5">Attended</label>
              <input
                type="number"
                min={0}
                value={active.attended}
                onChange={(e) =>
                  updateActive({ attended: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2.5 rounded-xl bg-bg border border-line text-fg text-sm focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1.5">Total Held</label>
              <input
                type="number"
                min={0}
                value={active.total}
                onChange={(e) =>
                  updateActive({ total: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2.5 rounded-xl bg-bg border border-line text-fg text-sm focus:outline-none focus:border-muted"
              />
            </div>
          </div>

          <div className="mt-3">
            <label className="block text-xs text-muted mb-1.5">Target %</label>
            <input
              type="number"
              min={1}
              max={100}
              value={active.target}
              onChange={(e) =>
                updateActive({
                  target: Math.min(100, Math.max(1, Number(e.target.value) || 75)),
                })
              }
              className="w-full px-3 py-2.5 rounded-xl bg-bg border border-line text-fg text-sm focus:outline-none focus:border-muted"
            />
          </div>

          <div className="flex gap-2 mt-4">
            <button
              onClick={() =>
                updateActive({
                  attended: active.attended + 1,
                  total: active.total + 1,
                })
              }
              className="flex-1 py-2.5 rounded-xl border border-line bg-bg text-sm hover:border-muted transition"
            >
              +1 Attended
            </button>
            <button
              onClick={() => updateActive({ total: active.total + 1 })}
              className="flex-1 py-2.5 rounded-xl border border-line bg-bg text-sm hover:border-muted transition"
            >
              +1 Bunked
            </button>
          </div>

          {/* Result */}
          <div className="mt-5 pt-4 border-t border-line">
            <div className="text-4xl font-bold tracking-tight tabular-nums">
              {result.current === null ? "—" : `${result.current.toFixed(1)}%`}
            </div>
            <p
              className={`mt-1.5 text-sm ${
                result.status === "ok"
                  ? "text-ok"
                  : result.status === "need" || result.status === "invalid"
                  ? "text-danger"
                  : "text-muted"
              }`}
            >
              {result.message}
            </p>
          </div>

          {/* Simulator */}
          <div className="mt-5 pt-4 border-t border-line">
            <div className="text-[11px] uppercase tracking-wider text-muted mb-3">
              What-if simulator
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted w-16">Attend</span>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={simAttend}
                  onChange={(e) => setSimAttend(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="text-xs tabular-nums w-5 text-right">{simAttend}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted w-16">Bunk</span>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={simBunk}
                  onChange={(e) => setSimBunk(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="text-xs tabular-nums w-5 text-right">{simBunk}</span>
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

          <div className="flex gap-2 mt-5">
            <button
              onClick={exportJson}
              className="flex-1 py-2 rounded-xl border border-line text-xs text-muted hover:border-muted"
            >
              Export
            </button>
            <button
              onClick={importJson}
              className="flex-1 py-2 rounded-xl border border-line text-xs text-muted hover:border-muted"
            >
              Import
            </button>
            <button
              onClick={() => {
                if (confirm("Reset this subject?")) {
                  updateActive({ attended: 0, total: 0, target: 75 });
                }
              }}
              className="flex-1 py-2 rounded-xl border border-line text-xs text-muted hover:border-muted"
            >
              Reset
            </button>
          </div>
        </div>

        <footer className="mt-8 text-center text-xs text-muted">
          100% local · no backend · data stays in your browser
          <br />
          <a
            href="https://github.com/lakshyakurup/bunkcalc"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-fg"
          >
            source
          </a>
        </footer>
      </div>
    </div>
  );
}
