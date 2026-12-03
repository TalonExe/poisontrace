import { Link } from "@tanstack/react-router";
import { ConditionBadge } from "../dashboard/ExperimentPanel";
import { batchPreviewPath } from "../dashboard/batchPreview";

function counts(attempts) {
  const failed = attempts.filter(attempt => attempt.failed).length;
  return `${attempts.length - failed} completed · ${failed} failed`;
}

function conditionLabel(condition) {
  return condition[0].toUpperCase() + condition.slice(1);
}

export function BatchPreviewHistory({ results }) {
  if (!results.length) return null;
  return <section className="card stitch-batch-results" aria-label="Synthetic batch previews">
    <h2>Synthetic batch previews</h2>
    <ul>
      {results.map(result => <li key={result.id}>
        <Link to={batchPreviewPath(result.id)}>Open synthetic batch preview</Link>
        <span> · {result.cases.map(item => item.name).join(", ")} · {counts(result.attempts)}</span>
      </li>)}
    </ul>
  </section>;
}

export function BatchPreviewResults({ path, results }) {
  const [, , , , id, , caseIndex, , attemptIndex] = path.split("/");
  const batch = results.find(result => result.id === id);
  const item = batch?.cases[Number(caseIndex) - 1];
  const attempt = item?.attempts[Number(attemptIndex) - 1];
  const batchPath = batchPreviewPath(id);
  const casePath = `${batchPath}/cases/${caseIndex}`;

  if (!batch || (caseIndex && !item) || (attemptIndex && !attempt)) {
    return <section className="card stitch-batch-results">
      <h2>Synthetic preview unavailable</h2>
      <p>Preview results are available until you refresh or sign out.</p>
      <Link to="/results/groups">Back to Groups</Link>
    </section>;
  }

  if (attempt) {
    return <section className="card stitch-batch-results">
      <Link to={casePath}>Back to case comparison</Link>
      <h2>{conditionLabel(attempt.condition)} sample trace</h2>
      <p>Synthetic replay · {item.name} · Repeat {attempt.repeat}</p>
      <p>{attempt.failed ? "Failed" : "Completed"} · {attempt.outcome}</p>
      <ol>{attempt.trace.map(event => <li key={event}>{event}</li>)}</ol>
    </section>;
  }

  if (item) {
    return <section className="card stitch-batch-results condition-comparison">
      <Link to={batchPath}>Back to batch preview</Link>
      <h2>{item.name}</h2>
      <p>Synthetic comparison · {item.case_id} · v{item.case_version}</p>
      <div className="group-condition-cards">
        {["clean", "poisoned", "defended"].map(condition => {
          const attempts = item.attempts.filter(attempt => attempt.condition === condition);
          const label = conditionLabel(condition);
          return <article className="group-condition-card" key={condition} data-condition={condition}>
            <h3><ConditionBadge condition={condition} /></h3>
            {attempts.length ? <ul>{attempts.map(attempt => <li key={attempt.repeat}>
              <p>{attempt.failed ? "Failed" : "Completed"} · {attempt.outcome}</p>
              <Link to={`${casePath}/attempts/${item.attempts.indexOf(attempt) + 1}`}>
                {label} sample trace · Repeat {attempt.repeat}
              </Link>
            </li>)}</ul> : <p>Not scheduled</p>}
          </article>;
        })}
      </div>
    </section>;
  }

  return <section className="card stitch-batch-results">
    <Link to="/results/groups">Back to Groups</Link>
    <h2>Synthetic batch preview</h2>
    <p>{batch.cases.length} Malicious cases · {counts(batch.attempts)}</p>
    <p>{batch.provider} · {batch.model} · {batch.repeats} {batch.repeats === 1 ? "repeat" : "repeats"}</p>
    {batch.fixture && <p>Evaluation fixture · {batch.fixture.family} · {batch.fixture.payload_id}</p>}
    <ul>
      {batch.cases.map((record, index) => <li key={record.case_id}>
        <Link to={`${batchPath}/cases/${index + 1}`}>{record.name} comparison</Link>
        <span> · {counts(record.attempts)}</span>
      </li>)}
    </ul>
  </section>;
}
