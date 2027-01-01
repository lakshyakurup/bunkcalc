import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calcAttendance } from "../math.js";

describe("calcAttendance", () => {
  it("handles empty total", () => {
    const r = calcAttendance(0, 0, 75);
    assert.equal(r.status, "empty");
    assert.equal(r.current, 0);
  });

  it("rejects A > T", () => {
    const r = calcAttendance(25, 24, 75);
    assert.equal(r.status, "invalid");
    assert.equal(r.current, null);
  });

  it("18/24 @ 75% → can skip 0", () => {
    const r = calcAttendance(18, 24, 75);
    assert.ok(Math.abs(r.current - 75) < 0.01);
    assert.equal(r.status, "ok");
    assert.equal(r.canSkip, 0);
  });

  it("19/24 @ 75% → can skip some", () => {
    const r = calcAttendance(19, 24, 75);
    assert.ok(r.current > 75);
    assert.equal(r.status, "ok");
    assert.ok(r.canSkip >= 1);
  });

  it("17/24 @ 75% → needs more", () => {
    const r = calcAttendance(17, 24, 75);
    assert.ok(r.current < 75);
    assert.equal(r.status, "need");
    assert.ok(r.need >= 1);
  });

  it("perfect @ 100% target", () => {
    const r = calcAttendance(10, 10, 100);
    assert.equal(r.status, "ok");
    assert.equal(r.canSkip, 0);
  });

  it("below 100% target", () => {
    const r = calcAttendance(0, 10, 100);
    assert.equal(r.status, "need");
    assert.equal(r.need, 10);
  });

  it("float case 3/4 @ 75", () => {
    const r = calcAttendance(3, 4, 75);
    assert.ok(Math.abs(r.current - 75) < 0.01);
    assert.equal(r.status, "ok");
  });
});
