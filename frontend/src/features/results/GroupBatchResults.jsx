import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

function progressLabel(progress) {
  return Object.entries(progress)
    .filter(([status, count]) => count || status === "completed")
    .map(([status, count]) => `${count} ${status}`).join(" · ");
}

export function GroupBatchResults({ runner, batchId }) {
  const [response, setResponse] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let timer;
    async function load() {
      try {
        const batch = await runner.getGroupBatch(batchId);
        if (!active) return;
        setResponse({ batchId, batch });
        if (["queued", "active"].includes(batch.status)) {
          timer = setTimeout(load, 1000);
        }
      } catch (error) {
        if (active) setResponse({ batchId, error: error.message });
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [runner, batchId, retry]);

  const current = response?.batchId === batchId ? response : null;
  const batch = current?.batch;
  if (current?.error) return <section className="card stitch-batch-results">
    <p role="alert">{current.error}</p>
    <button className="small-button" type="button" onClick={() => setRetry(value => value + 1)}>Retry batch results</button>
  </section>;
  return <section className="card stitch-batch-results" aria-label="Matched group batch">
    <Link to="/results/groups">Back to Groups</Link>
    <h2>Matched group batch</h2>
    {batch ? <>
      <p role="status">{batch.status} · {progressLabel(batch.progress)}</p>
      {batch.status === "interrupted" && <p>Saved attempts are available below. Rerun an individual matched group to execute its schedule again.</p>}
      <ul>{batch.groups.map(group => <li key={group.group_id}>
        <Link to={`/results/groups/${encodeURIComponent(group.group_id)}`}>{group.case.name} comparison</Link>
        <span> · {progressLabel(group.progress)}</span>
      </li>)}</ul>
    </> : <p role="status">Loading matched group batch…</p>}
  </section>;
}
