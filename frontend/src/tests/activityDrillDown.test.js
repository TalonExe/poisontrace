import assert from "node:assert/strict";
import test from "node:test";
import { activityLink, activityPeriod, buildActivityBuckets, readActivityFilter, selectActivity } from "../features/dashboard/activityPeriods.js";

test("a chart bucket and its Results link use the same exclusive-end range", () => {
  const { start, end } = activityPeriod(new Date(2026, 10, 25), "week");
  const nextDay = new Date(2026, 10, 24);
  const data = {
    attempts: [
      { at: +start / 1000, run_id: 11, status: "failed", provider: "openai" },
      { at: +nextDay / 1000, run_id: 22, status: "failed", provider: "openai" },
      { at: +end / 1000, run_id: 33, status: "failed", provider: "openai" },
    ],
    groups: [],
    reruns: [],
  };
  const { buckets } = buildActivityBuckets(data, start, end, "week");
  const link = activityLink("runs", buckets[0].start, buckets[0].end, "attempts", "failed");
  const selection = selectActivity(data, readActivityFilter(link.split("?")[1], "runs"));
  assert.deepEqual(buckets.map(bucket => bucket.failed), [1, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual([...selection.runIds], [11]);
});

test("two explicit reruns count separately against one saved group", () => {
  const selection = selectActivity({
    reruns: [{ group_id: "one", at: 15 }, { group_id: "one", at: 19 }, { group_id: "two", at: 20 }],
  }, { start: 10, end: 20, metric: "reruns" });
  assert.deepEqual([...selection.groupCounts], [["one", 2]]);
  assert.equal(selection.count, 2);
});
