/**
 * Canonical attendance & bunk-budget math engine.
 * Pure, deterministic, side-effect free.
 * All floating-point comparisons use a small epsilon.
 */

export type AttendanceResult = {
  current: number | null;
  canSkip: number;
  need: number;
  status: "ok" | "need" | "empty" | "invalid";
  message: string;
};

export type SubjectInput = {
  attended: number;
  total: number;
  target: number;
  /** Multiplier for lab/practical weight (default 1) */
  weight?: number;
};

const EPS = 1e-12;

/**
 * Compute current %, safe skips, or recovery streak.
 */
export function calcAttendance(
  A: number,
  T: number,
  P: number = 75
): AttendanceResult {
  A = Math.max(0, Number.isFinite(A) ? A : 0);
  T = Math.max(0, Number.isFinite(T) ? T : 0);
  P = Math.min(100, Math.max(1, Number.isFinite(P) ? P : 75));
  const p = P / 100;

  if (T === 0) {
    return {
      current: 0,
      canSkip: 0,
      need: 0,
      status: "empty",
      message: "No classes held yet.",
    };
  }

  if (A > T + EPS) {
    return {
      current: null,
      canSkip: 0,
      need: 0,
      status: "invalid",
      message: "Attended cannot exceed total classes.",
    };
  }

  const current = (A / T) * 100;

  if (p >= 1 - EPS) {
    if (Math.abs(A - T) < EPS) {
      return {
        current,
        canSkip: 0,
        need: 0,
        status: "ok",
        message: "Perfect attendance. You cannot skip any more.",
      };
    }
    const need = Math.ceil(T - A);
    return {
      current,
      canSkip: 0,
      need,
      status: "need",
      message: `Attend the next ${need} class${need === 1 ? "" : "es"} straight.`,
    };
  }

  if (current / 100 >= p - EPS) {
    const skip = Math.max(0, Math.floor(A / p - T));
    return {
      current,
      canSkip: skip,
      need: 0,
      status: "ok",
      message:
        skip === 0
          ? "You are exactly at target. No more skips."
          : `You can safely skip ${skip} more class${skip === 1 ? "" : "es"}.`,
    };
  }

  const need = Math.max(0, Math.ceil((p * T - A) / (1 - p)));
  return {
    current,
    canSkip: 0,
    need,
    status: "need",
    message: `Attend the next ${need} class${need === 1 ? "" : "es"} straight.`,
  };
}

/** Weighted variant — weight multiplies both attended and total for credit calc */
export function calcWeightedAttendance(
  attended: number,
  total: number,
  target: number,
  weight: number = 1
): AttendanceResult {
  const w = Math.max(0.1, Number.isFinite(weight) ? weight : 1);
  return calcAttendance(attended * w, total * w, target);
}

/** Project attendance after future attend/bunk actions */
export function simulate(
  A: number,
  T: number,
  P: number,
  extraAttend: number,
  extraBunk: number
): AttendanceResult {
  const a = Math.max(0, A + Math.max(0, extraAttend));
  const t = Math.max(0, T + Math.max(0, extraAttend) + Math.max(0, extraBunk));
  return calcAttendance(a, t, P);
}

/** Aggregate KPIs across subjects */
export function aggregateSubjects(subjects: SubjectInput[]) {
  let totalAttended = 0;
  let totalHeld = 0;
  let totalSafeBunks = 0;
  let atRisk = 0;
  let validCount = 0;
  let weightedPctSum = 0;

  for (const s of subjects) {
    const w = Math.max(0.1, s.weight ?? 1);
    const r = calcAttendance(s.attended * w, s.total * w, s.target);
    if (r.status === "invalid" || r.status === "empty") continue;
    validCount += 1;
    totalAttended += s.attended * w;
    totalHeld += s.total * w;
    totalSafeBunks += r.canSkip;
    if (r.status === "need") atRisk += 1;
    if (r.current !== null) weightedPctSum += r.current;
  }

  const overall =
    totalHeld > 0 ? (totalAttended / totalHeld) * 100 : 0;
  const projected =
    validCount > 0 ? weightedPctSum / validCount : 0;

  return {
    overall,
    totalSafeBunks,
    atRisk,
    projected,
    subjectCount: subjects.length,
    validCount,
  };
}

/** Safety index 0–100 for the semester badge */
export function semesterSafetyIndex(subjects: SubjectInput[]): number {
  if (subjects.length === 0) return 100;
  const { overall, atRisk, subjectCount } = aggregateSubjects(subjects);
  const riskPenalty = (atRisk / Math.max(1, subjectCount)) * 40;
  return Math.max(0, Math.min(100, Math.round(overall - riskPenalty)));
}
