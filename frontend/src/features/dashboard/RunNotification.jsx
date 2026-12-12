import { describeGroupProgress, savedGroupResultsPath } from "../results/matchedGroupPresentation";
import { useCallback, useEffect, useId, useRef } from "react";
import { Toaster, toast } from "sonner";
import { sessionGeneration } from "../../lib/http/sessionExpiry";
import { isOutstandingJob, observeInvestigationJobs, readInvestigationJobs } from "./investigationJobObserver";

const statusLabels = {
  queued: "queued",
  active: "running",
  completed: "complete",
  failed: "failed",
  interrupted: "interrupted",
};

const dismissalDelayMs = 6000;

export function RunNotification({ runner, notice: runNotice, setNotice, previewNotice, setPreviewNotice, onResults }) {
  const toasterId = useId();
  const toastId = useRef(null);
  const activeNotice = runNotice ?? previewNotice;
  const setActiveNotice = runNotice ? setNotice : setPreviewNotice;
  const busy = isOutstandingJob(activeNotice?.job);
  const runBusy = isOutstandingJob(runNotice?.job);
  const kind = runNotice?.kind;
  const jobId = runNotice?.job?.job_id;
  const terminal = Boolean(activeNotice && !busy && (activeNotice.job || activeNotice.error));

  const dismiss = useCallback(() => {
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
    readInvestigationJobs(runner).then((jobs) => {
      if (!active || generation !== sessionGeneration()) return;
      const investigations = jobs.filter((item) => !item.campaign_id && item.workflow !== "metadata-v1");
      const [latest] = investigations;
      const current = investigations.find(isOutstandingJob) ??
        (latest?.status === "interrupted" ? latest : null);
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

  useEffect(() => {
    if (!activeNotice) {
      if (toastId.current !== null) toast.dismiss(toastId.current);
      toastId.current = null;
      return;
    }
    toastId.current = toast.custom(
      () => <RunNotificationCard notice={activeNotice} dismiss={dismiss} onResults={onResults} />,
      {
        ...(toastId.current !== null && { id: toastId.current }),
        toasterId,
        duration: Infinity,
        dismissible: terminal,
        onDismiss: dismiss,
      },
    );
  }, [activeNotice, dismiss, onResults, terminal, toasterId]);
  useEffect(() => () => {
    if (toastId.current !== null) toast.dismiss(toastId.current);
    toastId.current = null;
  }, []);

  return <Toaster id={toasterId} className="run-notification-toaster" style={{ "--width": "384px" }} />;
}

function RunNotificationCard({ notice, dismiss, onResults }) {
  const job = notice.job;
  const group = notice.kind === "group";
  const preview = notice.kind === "batch-preview";
  const batch = notice.kind === "batch";
  const label = preview ? "Synthetic batch preview" : batch ? "Matched group batch" : group ? "Matched group" : "Single run";
  const pending = isOutstandingJob(job) || (!job && !notice.error);
  const outcome = preview ? notice.resultPath : (batch || group)
    ? savedGroupResultsPath(job)
    : job?.run_id && ("/results/runs/" + encodeURIComponent(job.run_id));
  const title = job ? `${label} ${statusLabels[job.status] ?? job.status}`
    : notice.error ? `${label} could not start` : `Starting ${label.toLowerCase()}…`;

  function openOutcome() {
    dismiss();
    onResults(outcome);
  }

  const progress = notice.progress ?? job?.progress;
  const { counts, settled, total } = describeGroupProgress(progress);
  const status = job?.status ?? (notice.error ? "failed" : "starting");

  return (
    <section className="run-notification" aria-label="Run notification" data-status={status}>
      <header className="run-notification-heading">
        <h2><span aria-hidden="true" />Execution Monitor</h2>
        <span className="run-notification-badge">
          {statusLabels[status] ?? status}
        </span>
      </header>
      <div className="run-notification-card">
        <div role={notice.error ? "alert" : "status"} aria-atomic="true">
          <strong>{title}</strong>
          {notice.error && <p>{notice.error}</p>}
          {progress && (
            <p>
              {counts.completed} completed
              {counts.failed > 0 && <> · {counts.failed} failed</>}
              {counts.interrupted > 0 && <> · {counts.interrupted} interrupted</>}
              {counts.missing > 0 && <> · {counts.missing} missing</>}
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
