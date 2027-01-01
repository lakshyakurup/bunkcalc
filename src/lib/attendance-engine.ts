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

const EPS = 1e-12;

/**
 * Compute current % , safe skips, or recovery streak.
 * @param A classes attended (≥ 0)
 * @param T total classes held (≥ 0)
 * @param P target percentage (1–100)
 */
export function calcAttendance(
  A: number,
  T: number,
  P: number = 75
): AttendanceResult {
  // Coerce & clamp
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

  // 100 % target → avoid division by zero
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
