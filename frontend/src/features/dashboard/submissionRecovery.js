import { useEffect, useEffectEvent, useState } from "react";
import { observeInvestigationJobs } from "./investigationJobObserver";

export function useSubmissionIntent(storage, key) {
  const [pending, setPending] = useState(() => {
    try {
      return JSON.parse(storage.getItem(key) || "null");
    } catch {
      return null;
    }
  });

  function retain(value) {
    storage.setItem(key, JSON.stringify(value));
    setPending(value);
  }

  return [pending, retain];
}

export function prepareSubmissionIntent(pending, request, mismatchMessage) {
  const signature = JSON.stringify(request);
  if (pending?.signature === signature) {
    const { jobId, ...submission } = pending;
    return submission;
  }
  if (pending && !pending.jobId) throw new Error(mismatchMessage);
  return { intent: crypto.randomUUID(), signature };
}

export function clearsSubmissionIntent(error, { keepConflict = false } = {}) {
  return [400, 404, 409, 422].includes(error.status) && !(keepConflict && error.status === 409);
}


export function useSubmissionJob({ runner, kind, enabled, pending, onJob, onSettled, onError }) {
  const jobId = pending?.jobId;
  const update = useEffectEvent(({ job, busy }) => {
    onJob(job);
    if (pending?.jobId === job.job_id && !busy) onSettled(job, pending);
  });
  const reportError = useEffectEvent(onError);

  useEffect(() => {
    if (!enabled) return;
    return observeInvestigationJobs({
      runner, kind, jobId,
      onUpdate: observation => update(observation),
      onError: error => reportError(error),
    });
  }, [runner, kind, enabled, jobId]);
}
