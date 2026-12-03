import { useCallback, useEffect, useState } from "react";
import { sessionGeneration } from "../../lib/http/sessionExpiry";
import { observeInvestigationJobs } from "./investigationJobObserver";

const statusLabels = {
  queued: "queued",
  active: "running",
  completed: "complete",
  failed: "failed",
  interrupted: "interrupted",
};

const dismissalDelayMs = 6000;

function isBusy(job) {
  return job?.status === "queued" || job?.status === "active";
}

export function RunNotification({ runner, notice: runNotice, setNotice, previewNotice, setPreviewNotice, onResults }) {
  const [dismissedNotice, setDismissedNotice] = useState(null);
  const activeNotice = runNotice ?? previewNotice;
  const setActiveNotice = runNotice ? setNotice : setPreviewNotice;
  const busy = isBusy(activeNotice?.job);
  const runBusy = isBusy(runNotice?.job);
  const kind = runNotice?.kind;
  const jobId = runNotice?.job?.job_id;
  const terminal = Boolean(activeNotice && !busy && (activeNotice.job || activeNotice.error));

  const dismiss = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      setDismissedNotice(activeNotice);
    }
    setActiveNotice(current => current === activeNotice ? null : current);
  }, [activeNotice, setActiveNotice]);

  useEffect(() => {
    if (!terminal) return;
    const timer = window.setTimeout(dismiss, dismissalDelayMs);
    return () => window.clearTimeout(timer);
  }, [terminal, dismiss]);

  useEffect(() => {
    let active = true;
    const generation = sessionGeneration();
    runner.listInvestigationJobs().then((jobs) => {
      if (!active || generation !== sessionGeneration()) return;
      const current = jobs.find((item) => isBusy(item) &&
        !item.campaign_id && item.workflow !== "metadata-v1");
      if (current) setNotice((previous) => previous ?? {
        kind: current.batch_id ? "batch" : current.group_id ? "group" : "single",
        job: current,
        progress: current.progress,
      });
    }).catch(() => {});
    return () => { active = false; };
  }, [runner, setNotice]);

  useEffect(() => {
    if (!runBusy || !jobId) return;
    return observeInvestigationJobs({
      runner,
      kind,
      jobId,
      onUpdate: ({ job: current, progress }) => {
        setNotice((previous) => previous?.job?.job_id === jobId
          ? { ...previous, job: current, progress }
          : previous);
      },
      onError: () => {},
    });
  }, [runner, runBusy, kind, jobId, setNotice]);

  const notice = activeNotice ?? dismissedNotice;
  if (!notice) return null;

  const dismissed = !activeNotice;
  const job = notice.job;
  const group = notice.kind === "group";
  const preview = notice.kind === "batch-preview";
  const batch = notice.kind === "batch";
  const label = preview ? "Synthetic batch preview" : batch ? "Matched group batch" : group ? "Matched group" : "Single run";
  const pending = busy || (!job && !notice.error);
  const outcome = preview ? notice.resultPath : batch
    ? job?.batch_id && `/results/groups/batch-jobs/${encodeURIComponent(job.batch_id)}` : group
    ? job?.group_id && `/results/groups/${encodeURIComponent(job.group_id)}`
    : job?.run_id && `/results/runs/${encodeURIComponent(job.run_id)}`;
  const title = job ? `${label} ${statusLabels[job.status] ?? job.status}`
    : notice.error ? `${label} could not start` : `Starting ${label.toLowerCase()}…`;

  function openOutcome() {
    setDismissedNotice(null);
    setActiveNotice(null);
    onResults(outcome);
  }

  const progress = notice.progress ?? job?.progress;
  const settled = progress ? progress.completed + progress.failed + progress.interrupted + progress.missing : 0;
  const total = progress ? settled + progress.queued + progress.active : 0;
  const status = job?.status ?? (notice.error ? "failed" : "starting");

  return (
    <section className="run-notification" aria-label="Run notification" data-status={status}
      data-dismissed={dismissed} inert={dismissed} aria-hidden={dismissed || undefined}
      onTransitionEnd={event => {
        if (dismissed && event.target === event.currentTarget && event.propertyName === "opacity") {
          setDismissedNotice(null);
        }
      }}>
      <header className="run-notification-heading">
        <h2><span aria-hidden="true" />Execution Monitor</h2>
        <span className="run-notification-badge">
          {statusLabels[status] ?? status}
        </span>
      </header>
      <div className="run-notification-card">
        <div role={notice.error && !group ? "alert" : "status"} aria-atomic="true">
          <strong>{title}</strong>
          {notice.error && <p>{notice.error}</p>}
          {progress && (
            <p>
              {progress.completed} completed
              {progress.failed > 0 && <> · {progress.failed} failed</>}
              {progress.interrupted > 0 && <> · {progress.interrupted} interrupted</>}
              {progress.missing > 0 && <> · {progress.missing} missing</>}
              {total > 0 && <> · {total} scheduled</>}
            </p>
          )}
          {job?.status === "interrupted" && <p>The execution outcome is uncertain.</p>}
        </div>
        {pending && total > 0 && (
          <div className="run-notification-meter" style={{ "--notification-progress": settled / total }}>
            <progress className="run-notification-progress" aria-label={preview ? "Batch preview progress" : batch ? "Matched group batch progress" : "Matched group progress"} max={total} value={settled} />
          </div>
        )}
        {pending && total === 0 && (
          <progress
            className="run-notification-progress"
            aria-label={group ? "Matched group progress" : "Single run progress"}
          />
        )}
        {!pending && (
          <div className="run-notification-actions">
            <button type="button" className="text-button" aria-label="Dismiss run notification" onClick={dismiss}>Dismiss</button>
            {outcome && <button type="button" className="run-button" onClick={openOutcome}>See the results</button>}
          </div>
        )}
      </div>
      {!pending && <div className="run-notification-countdown" aria-hidden="true"
        style={{ "--notification-dismissal-delay": `${dismissalDelayMs}ms` }} />}
    </section>
  );
}
