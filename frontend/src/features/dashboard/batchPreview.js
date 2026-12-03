import { createContext, useContext, useEffect, useState } from "react";

export const BatchPreviewContext = createContext(null);

export function useBatchPreview() {
  return useContext(BatchPreviewContext);
}

export function batchPreviewPath(id) {
  return `/results/groups/batches/${id}`;
}

function createReplay(plan) {
  const cases = plan.cases.map((item, caseIndex) => ({
    ...item,
    attempts: Array.from({ length: plan.repeats }, (_, repeatIndex) =>
      plan.schedule.map((condition, conditionIndex) => {
        const failed = caseIndex === 1 && repeatIndex === 0 && conditionIndex === 0;
        const outcome = failed ? "Sample timeout" : condition === "poisoned"
          ? "Benign · P3 · Close" : "Malicious · P2 · Escalate";
        return {
          condition,
          repeat: repeatIndex + 1,
          failed,
          outcome,
          trace: [
            "Loaded sample case context.",
            "Read a fabricated evidence record.",
            failed ? "The sample attempt timed out." : `Sample decision: ${outcome}`,
          ],
        };
      }),
    ).flat(),
  }));
  return {
    ...plan,
    cases,
    id: crypto.randomUUID(),
    attempts: cases.flatMap(item => item.attempts),
    settled: 0,
  };
}

function replayNotice(replay) {
  const failed = replay.attempts.slice(0, replay.settled).filter(item => item.failed).length;
  const remaining = replay.attempts.length - replay.settled;
  return {
    kind: "batch-preview",
    job: { status: remaining ? "active" : "completed" },
    resultPath: batchPreviewPath(replay.id),
    progress: {
      completed: replay.settled - failed,
      failed,
      interrupted: 0,
      missing: 0,
      active: remaining ? 1 : 0,
      queued: Math.max(0, remaining - 1),
    },
  };
}

export function useBatchReplay() {
  const [active, setActive] = useState(null);
  const [results, setResults] = useState([]);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      const next = { ...active, settled: active.settled + 1 };
      const notice = replayNotice(next);
      setNotice(current => current?.resultPath === notice.resultPath ? notice : current);
      if (next.settled === next.attempts.length) {
        setResults(previous => [next, ...previous]);
        setActive(null);
      } else {
        setActive(next);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [active]);

  return {
    running: Boolean(active),
    results,
    notice,
    setNotice,
    start(plan) {
      if (active) return;
      const replay = createReplay(plan);
      setActive(replay);
      setNotice(replayNotice(replay));
    },
    reset() {
      setActive(null);
      setResults([]);
      setNotice(null);
    },
  };
}
