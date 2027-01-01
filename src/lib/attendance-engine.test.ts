import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calcAttendance,
  simulate,
  calcWeightedAttendance,
  aggregateSubjects,
  semesterSafetyIndex,
} from "./attendance-engine";

describe("calcAttendance", () => {
  it("(0,0,75) → empty", () => {
    const r = calcAttendance(0, 0, 75);
    assert.equal(r.status, "empty");
    assert.equal(r.current, 0);
  });

  it("(18,24,75) → exactly 75%, canSkip 0", () => {
    const r = calcAttendance(18, 24, 75);
    assert.ok(Math.abs((r.current ?? 0) - 75) < 0.01);
    assert.equal(r.status, "ok");
    assert.equal(r.canSkip, 0);
  });

  it("(19,24,75) → above, canSkip ≥ 1", () => {
    const r = calcAttendance(19, 24, 75);
    assert.ok((r.current ?? 0) > 75);
    assert.equal(r.status, "ok");
    assert.ok(r.canSkip >= 1);
  });

  it("(17,24,75) → below, need ≥ 1", () => {
    const r = calcAttendance(17, 24, 75);
    assert.ok((r.current ?? 0) < 75);
    assert.equal(r.status, "need");
    assert.ok(r.need >= 1);
  });

  it("(25,24,75) → invalid", () => {
    const r = calcAttendance(25, 24, 75);
    assert.equal(r.status, "invalid");
    assert.equal(r.current, null);
  });

  it("(10,10,100) → perfect", () => {
    const r = calcAttendance(10, 10, 100);
    assert.equal(r.status, "ok");
    assert.equal(r.canSkip, 0);
  });

  it("(0,10,100) → need 10", () => {
    const r = calcAttendance(0, 10, 100);
    assert.equal(r.status, "need");
    assert.equal(r.need, 10);
  });

  it("(3,4,75) → exact boundary", () => {
    const r = calcAttendance(3, 4, 75);
    assert.ok(Math.abs((r.current ?? 0) - 75) < 0.01);
    assert.equal(r.status, "ok");
  });

  it("negative inputs are clamped", () => {
    const r = calcAttendance(-5, -3, 75);
    assert.equal(r.status, "empty");
  });

  it("NaN / Infinity safe", () => {
    const r = calcAttendance(NaN, Infinity, 75);
    assert.equal(r.status, "empty");
  });
});

describe("simulate", () => {
  it("projects correctly", () => {
    const r = simulate(18, 24, 75, 2, 1);
    assert.ok(r.current !== null);
    assert.ok(Math.abs((r.current ?? 0) - (20 / 27) * 100) < 0.01);
  });
});

describe("calcWeightedAttendance", () => {
  it("weight 2 doubles credit", () => {
    const r = calcWeightedAttendance(9, 12, 75, 2);
    // equivalent to 18/24
    assert.ok(Math.abs((r.current ?? 0) - 75) < 0.01);
    assert.equal(r.status, "ok");
  });
});

describe("aggregateSubjects", () => {
  it("computes overall and at-risk", () => {
    const agg = aggregateSubjects([
      { attended: 18, total: 24, target: 75 },
      { attended: 10, total: 20, target: 75 },
    ]);
    assert.ok(agg.overall > 0);
    assert.equal(agg.atRisk, 1);
    assert.ok(agg.totalSafeBunks >= 0);
  });
});

describe("semesterSafetyIndex", () => {
  it("returns 0–100", () => {
    const idx = semesterSafetyIndex([
      { attended: 18, total: 24, target: 75 },
      { attended: 19, total: 24, target: 75 },
    ]);
    assert.ok(idx >= 0 && idx <= 100);
  });

  it("empty subjects → 100", () => {
    assert.equal(semesterSafetyIndex([]), 100);
  });
});
