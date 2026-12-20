import { test } from "node:test";
import assert from "node:assert/strict";
import { listPage, PAGE } from "../admin/public/post-list.js";
import { madeDay, newestFirst } from "../admin/functions/api/posts.js";

const post = (code, made, extra = {}) => ({ code, made, updated: `${made}T10:00:00Z`, title: code, pictures: ["a", "b"], ...extra });
const sets = Array.from({ length: 45 }, (_, i) => post(`A${String(i).padStart(3, "0")}`.slice(0, 4), `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`));

test("the full list shows every post in pages of 20, newest first by default", () => {
  const first = listPage(sets, { today: "2026-12-20" });
  assert.equal(first.total, 45);
  assert.equal(first.pages, 3);
  assert.equal(first.rows.length, PAGE);
  const days = first.rows.map((s) => s.made);
  assert.deepEqual(days, [...days].sort().reverse());
  assert.equal(listPage(sets, { page: 3, today: "2026-12-20" }).rows.length, 5);
  // A page past the end shows the last one.
  assert.equal(listPage(sets, { page: 9, today: "2026-12-20" }).page, 3);
});

test("other orders and the running/ended filter", () => {
  const few = [post("BBBB", "2026-11-02", { until: "2026-12-26", title: "乙" }), post("AAAA", "2026-11-05", { until: "2026-11-30", title: "甲", pictures: ["x"] }), post("CCCC", "2026-11-01", { title: "丙", pictures: ["1", "2", "3"] })];
  const codes = (o) => listPage(few, { today: "2026-12-20", ...o }).rows.map((s) => s.code);
  assert.deepEqual(codes({}), ["AAAA", "BBBB", "CCCC"]);
  assert.deepEqual(codes({ sort: "oldest" }), ["CCCC", "BBBB", "AAAA"]);
  assert.deepEqual(codes({ sort: "ending" }), ["AAAA", "BBBB", "CCCC"]);
  assert.deepEqual(codes({ sort: "code" }), ["AAAA", "BBBB", "CCCC"]);
  assert.deepEqual(codes({ sort: "cards" }), ["CCCC", "BBBB", "AAAA"]);
  assert.deepEqual(codes({ show: "running" }), ["BBBB", "CCCC"]);
  assert.deepEqual(codes({ show: "ended" }), ["AAAA"]);
  assert.deepEqual(codes({ q: "11-02" }), ["BBBB"]);
});

test("the API takes the made day from dates.json, else the day the post was last drawn", () => {
  assert.equal(madeDay({ code: "AAAA", updated: "2026-12-18T07:00:00Z" }, { AAAA: "2026-11-12" }), "2026-11-12");
  assert.equal(madeDay({ code: "AAAA", updated: "2026-12-18T07:00:00Z" }, null), "2026-12-18");
  const list = [{ code: "X", made: "2026-11-01", updated: "b" }, { code: "Y", made: "2026-12-01", updated: "a" }].sort(newestFirst);
  assert.deepEqual(list.map((p) => p.code), ["Y", "X"]);
});
