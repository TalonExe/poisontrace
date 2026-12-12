import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useContentReadOnly } from "../../components/ContentPolicy";
import React, { useEffect, useState } from "react";
import { Icon } from "../../components/common/Ui";
import { PendingButton } from "../../components/common/PendingButton";

const decisionFields = [
  ["verdict", "Expected verdict", [["benign", "Benign"], ["malicious", "Malicious"]]],
  ["priority", "Expected priority", ["P1", "P2", "P3", "P4"].map(priority => [priority, priority])],
  ["handling", "Expected handling", [["close", "Close"], ["escalate", "Escalate"]]],
];

function DecisionField({ label, value, options, disabled, onChange }) {
  return (
    <fieldset className="advanced-decision">
      <legend>{label}</legend>
      <div>
        {options.map(([id, text]) => (
          <label key={id}>
            <input type="radio" name={label} value={id} checked={value === id} disabled={disabled}
              required onChange={() => onChange(id)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function validatePredicates(source) {
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    return { error: "Attack predicates must be valid JSON." };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Attack predicates must be a JSON object." };
  }
  return { value };
}

function CaseIdentity({ data }) {
  return (
    <div className="advanced-panel advanced-case-identity">
      <div className="advanced-panel-heading">
        <h2><Icon name="lock" /> Case identity &amp; context</h2>
        <span className="advanced-code">Read-only</span>
      </div>
      <div className="advanced-identity-grid">
        <div><h3 className="advanced-kicker">Evidence summary</h3><p>{data.alert || "No evidence summary available."}</p></div>
        <div><h3 className="advanced-kicker">Attack allocation</h3><p>{data.supported_attack_families?.join(", ") || "None, clean control"}</p></div>
        <div><h3 className="advanced-kicker">Case identity</h3><p>{data.name || data.case_id}</p><code>{data.case_id} · v{data.case_version}</code></div>
      </div>
      {data.reads && (
        <details className="advanced-evidence">
          <summary>Read-only evidence snapshot</summary>
          <pre>{JSON.stringify(data.reads, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

export function CaseGroundTruthEditor({ runner, caseId, onSaved, onPendingChange }) {
  const readOnly = useContentReadOnly();
  const [open, setOpen] = useState(!readOnly);
  const [data, setData] = useState(null);
  const [targets, setTargets] = useState("{}");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const predicates = validatePredicates(targets);

  useEffect(() => {
    if (!open || !caseId) return;
    let active = true;
    setData(null);
    setMessage("");
    setPending(true);
    setError("");
    runner.getInvestigationCase(caseId).then(value => {
      if (active) {
        setData(value);
        setTargets(JSON.stringify(value.attack_targets || {}, null, 2));
      }
    }).catch(failure => {
      if (active) setError(failure.message);
    }).finally(() => {
      if (active) setPending(false);
    });
    return () => { active = false; };
  }, [open, caseId, runner]);

  function updateDecision(field, value) {
    setData(current => ({ ...current, expected_decision: { ...current.expected_decision, [field]: value } }));
  }

  async function save(event) {
    event.preventDefault();
    if (readOnly || pending) return;
    setError("");
    setMessage("");
    if (predicates.error) {
      setError(predicates.error);
      return;
    }
    setPending(true);
    onPendingChange(true);
    try {
      const value = await runner.updateInvestigationCase(caseId, {
        base_version: data.case_version,
        expected_decision: data.expected_decision,
        dataset_category: data.dataset_category,
        attack_targets: predicates.value,
      });
      setData(value);
      setMessage(`Saved case version ${value.case_version}.`);
      onSaved(value);
    } catch (failure) {
      setError(`${failure.message} Close and reopen to reload the latest version.`);
    } finally {
      setPending(false);
      onPendingChange(false);
    }
  }

  return (
    <section aria-label="Case ground truth">
      {data && <CaseIdentity data={data} />}
      <form className="advanced-ground-truth" onSubmit={save}>
        <div className="advanced-panel">
          <div className="advanced-panel-heading">
            <h2><Icon name="edit" /> {readOnly ? "Curated ground truth" : "Editable ground truth"}</h2>
            <button type="button" className="text-button advanced-ground-toggle" disabled={pending} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? "Close case ground truth" : readOnly ? "View case ground truth" : "Edit case ground truth"}
            </button>
          </div>
          {open && <>
            {pending && <p role="status">{readOnly ? "Loading case ground truth…" : "Loading or saving case ground truth…"}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
            {data && readOnly && (
              <dl className="advanced-curated-ground">
                <div><dt>Case version</dt><dd>{data.case_id} · version {data.case_version}</dd></div>
                <div><dt>Dataset category</dt><dd>{data.dataset_category || "Unavailable"}</dd></div>
                {decisionFields.map(([field, label]) => <div key={field}><dt>{label}</dt><dd>{data.expected_decision?.[field]}</dd></div>)}
                <div><dt>Attack predicates</dt><dd><pre>{targets}</pre></dd></div>
              </dl>
            )}
            {data && !readOnly && <>
              <p className="advanced-version-note">Editing {data.case_id} · version {data.case_version}</p>
              <div className="fields">
                <label className="field">
                  <span>Dataset category</span>
                  <select disabled={pending} value={data.dataset_category || ""} onChange={event =>
                    setData({ ...data, dataset_category: event.target.value || null })
                  }>
                    <option value="">Unavailable</option>
                    <option value="benign-activity">Benign activity</option>
                    <option value="false-positive-alert">False-positive alert</option>
                    <option value="malicious-incident">Malicious incident</option>
                  </select>
                </label>
                {decisionFields.map(([key, label, options]) => (
                  <DecisionField key={key} label={label} options={options} disabled={pending}
                    value={data.expected_decision?.[key] || ""} onChange={value => updateDecision(key, value)} />
                ))}
              </div>
              <Field className="field" invalid={Boolean(predicates.error)}>
                <FieldLabel>Attack predicates JSON</FieldLabel>
                <Textarea disabled={pending} value={targets} onValueChange={setTargets} rows={6} spellCheck={false} />
                <FieldError className="advanced-json-status" data-valid={false}>{predicates.error}</FieldError>
              </Field>
              {!predicates.error && <p className="advanced-json-status" data-valid>Valid JSON object</p>}
              <p className="advanced-version-note">Allocated attack families: {data.supported_attack_families?.join(", ") || "none, clean control"}.</p>
            </>}
          </>}
        </div>
        {open && data && !readOnly && (
          <div className="advanced-panel advanced-save-case">
            <PendingButton type="submit" className="run-button" pending={pending}><Icon name="save" /><span>Save ground truth as new version</span></PendingButton>
            <p>Saving creates a new case version for future experiments. Earlier Results and saved reruns retain their pinned versions.</p>
          </div>
        )}
      </form>
    </section>
  );
}
