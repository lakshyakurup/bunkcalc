/**
 * Pure attendance math engine for BunkCalc
 * @param {number} A - classes attended
 * @param {number} T - total classes held
 * @param {number} P - target percentage (1-100)
 */
export function calcAttendance(A, T, P = 75) {
  A = Math.max(0, Number(A) || 0);
  T = Math.max(0, Number(T) || 0);
  P = Math.min(100, Math.max(1, Number(P) || 75));
  const p = P / 100;

  if (T === 0) {
    return { current: 0, canSkip: 0, need: 0, status: "empty", message: "No classes held yet." };
  }
  if (A > T) {
    return { current: null, canSkip: 0, need: 0, status: "invalid", message: "Attended cannot exceed total classes." };
  }

  const current = (A / T) * 100;

  // Target 100% — avoid division by zero
  if (p >= 1) {
    if (A === T) {
      return { current, canSkip: 0, need: 0, status: "ok", message: "Perfect attendance. You cannot skip any more." };
    }
    return { current, canSkip: 0, need: T - A, status: "need", message: `Attend the next ${T - A} class${T - A === 1 ? "" : "es"} straight.` };
  }

  if (current / 100 >= p - 1e-12) {
    const skip = Math.max(0, Math.floor(A / p - T));
    return {
      current,
      canSkip: skip,
      need: 0,
      status: "ok",
      message: skip === 0
        ? "You are exactly at target. No more skips."
        : `You can safely skip ${skip} more class${skip === 1 ? "" : "es"}.`
    };
  }

  const need = Math.max(0, Math.ceil((p * T - A) / (1 - p)));
  return {
    current,
    canSkip: 0,
    need,
    status: "need",
    message: `Attend the next ${need} class${need === 1 ? "" : "es"} straight.`
  };
}
