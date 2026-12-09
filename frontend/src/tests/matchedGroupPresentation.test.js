import assert from "node:assert/strict";
import test from "node:test";
import { describeGroupProgress, savedGroupResultsPath } from "../features/results/matchedGroupPresentation.js";

test("saved progress retains every slot outcome and counts only terminal slots as settled", () => {
  const progress = describeGroupProgress({
    completed: 2, failed: 1, interrupted: 1, missing: 2, queued: 1, active: 1,
  });
  assert.equal(progress.settled, 6);
  assert.equal(progress.total, 8);
  assert.equal(progress.label, "2 completed · 1 failed · 1 interrupted · 2 missing · 1 queued · 1 active");
});

test("durable batch jobs open the batch and individual groups open the comparison", () => {
  assert.equal(savedGroupResultsPath({ batch_id: "batch/1", group_id: "group/2" }), "/results/groups/batch-jobs/batch%2F1");
  assert.equal(savedGroupResultsPath({ group_id: "group/2" }), "/results/groups/group%2F2");
  assert.equal(savedGroupResultsPath({ job_id: "pending" }), undefined);
});
