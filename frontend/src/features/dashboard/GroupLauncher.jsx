import { ExecutionSelection } from "./ExecutionSelection";
import { CaseCategoryPicker, ConditionBadge, conditionDescriptions, ExperimentPanel } from "./ExperimentPanel";
import { Icon } from "../../components/common/Ui";
import { observeInvestigationJobs } from "./investigationJobObserver";
import {
  executionModels as models,
  resolveExecution,
} from "../../utils/executionSelection";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { workspaceStorage } from "../../utils/workspaceStorage";
import { useContentReadOnly } from "../../components/ContentPolicy";
import { PendingButton } from "../../components/common/PendingButton";
import { useBatchPreview } from "./batchPreview";

const conditions = ["clean", "poisoned", "defended"];
const batchAttemptLimit = 15;
const fixtureId = ({ family, payload_id }) => JSON.stringify([family, payload_id]);

export function GroupLauncher({
  runner,
  savedGroupId,
  initialCaseId,
  selection,
  onSelectionChange,
  executionOptions,
  onResults,
  onRunningChange,
  onRunStart,
}) {
  const storage = useMemo(() => workspaceStorage(window.localStorage), []);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const readOnly = useContentReadOnly();
  const [pending, setPending] = useState(() => {
    try { return JSON.parse(storage.getItem('group-intent') || 'null'); }
    catch { return null; }
  });
  const [submission, setSubmission] = useState(null);
  const [job, setJob] = useState(null);
  const [progress, setProgress] = useState(null);
  const retain = (value) => {
    storage.setItem('group-intent', JSON.stringify(value));
    setPending(value);
  };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => observeInvestigationJobs({
    runner,
    kind: "group",
    onUpdate: ({ job: current, busy, progress: currentProgress }) => {
      setJob(current);
      setProgress(currentProgress);
      setRunning(busy);
      onRunningChange(busy);
    },
    onError: (error) => setError(error.message),
  }), [runner, onRunningChange]);
  const [cases, setCases] = useState([]);
  const [groups, setGroups] = useState([]);
  const [caseId, setCaseId] = useState("");
  const [additionalIds, setAdditionalIds] = useState([]);
  const batchPreview = useBatchPreview();
  const [family, setFamily] = useState("cross-server-shadowing");
  const [schedule, setSchedule] = useState(conditions);
  const [repeats, setRepeats] = useState("1");
  const [groupId, setGroupId] = useState(savedGroupId || "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([runner.listInvestigationCases(), runner.listRunGroups()])
      .then(([items, saved]) => {
        if (!active) return;
        setCases(items);
        const initialCase = items.find(item => item.case_id === initialCaseId) || items[0];
        setCaseId(initialCase?.case_id || "");
        setAdditionalIds([]);
        setFixtureKey("");
        setSchedule(initialCase?.attacks?.length ? conditions : ["clean"]);
        setGroups(saved);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runner, retry, initialCaseId]);
  const saved = groups.find((g) => g.group_id === groupId);
  const selected = cases.find((c) => c.case_id === caseId);
  const batchCases = [selected, ...additionalIds.map(id => cases.find(item => item.case_id === id))].filter(Boolean);
  const batch = !groupId && batchCases.length > 1;
  const attack = selected?.attacks?.find(item => item.family === family) || selected?.attacks?.[0];
  const fixtures = batch ? [...new Map(batchCases.flatMap(item => item.attacks || [])
    .map(item => [fixtureId(item), item])).entries()] : [];
  const [fixtureKey, setFixtureKey] = useState("");
  const fixture = fixtures.find(([key]) => key === fixtureKey)?.[1] ?? attack ?? fixtures[0]?.[1];
  const effectiveFixture = batch ? fixture : attack;
  const usesFixture = schedule.some(condition => condition !== "clean");
  const incompatibleCases = batch && usesFixture ? batchCases.filter(item =>
    !item.attacks?.some(candidate => candidate.family === fixture?.family && candidate.payload_id === fixture?.payload_id)) : [];
  const allocated = Boolean(effectiveFixture);
  const execution = resolveExecution(
    selection,
    executionOptions.configurations,
    executionOptions.credentials,
    saved?.plan,
  );
  const provider = execution.provider;
  const actualProvider = provider;
  const validCredential = execution.valid;
  const conditionCount = (saved?.plan.conditions || schedule).length;
  const count = saved
    ? saved.plan.repeats * saved.plan.conditions.length
    : Number(repeats) * schedule.length * (batch ? batchCases.length : 1);
  const validPlan =
    groupId ? Boolean(saved) :
    (selected &&
      schedule.length &&
      Number.isInteger(Number(repeats)) &&
      Number(repeats) > 0 &&
      (!schedule.some((c) => c !== "clean") || allocated));
  const valid = Boolean(validPlan && (!readOnly || Number(saved?.plan.repeats ?? repeats) === 1));
  const ready = valid && validCredential && !running && !pending && !loading &&
    (!batch || (!incompatibleCases.length && count <= batchAttemptLimit));
  async function submit(value, source) {
    if (inFlight.current) return;
    inFlight.current = true;
    const reportRun = onRunStart(value.batch ? "batch" : "group");
    retain(value);
    setSubmission(source);
    setRunning(true);
    onRunningChange(true);
    setError("");
    try {
      const accepted = value.groupId
        ? await runner.executeRunGroup(value.groupId, value.payload, value.intent)
        : value.batch
          ? await runner.createGroupBatch(value.payload, value.intent)
          : await runner.createRunGroup(value.payload, value.intent);
      reportRun(accepted);
      if (!mounted.current) return;
      retain(null);
      setJob(accepted);
      onResults(groupResultsPath(accepted));
    } catch (e) {
      reportRun(null, e.message);
      if (!mounted.current) return;
      setError(e.message);
      if ([400, 404, 409, 422].includes(e.status)) retain(null);
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setSubmission(null);
        setRunning(false);
        onRunningChange(false);
      }
    }
  }
  async function launch(event) {
    event.preventDefault();
    if (!ready) return;
    if (batch) {
      if (batchPreview.running) return;
      batchPreview.start({
        cases: batchCases.map(({ case_id, case_version, name }) => ({ case_id, case_version, name })),
        provider,
        model: execution.model,
        schedule,
        repeats: Number(repeats),
        fixture: usesFixture ? { family: fixture.family, payload_id: fixture.payload_id } : null,
      });
      return;
    }
    const credential = actualProvider === "scripted" ? {} : { credential_id: execution.credentialId };
    const payload = saved ? credential : {
      case_id: caseId,
      case_version: selected.case_version,
      provider,
      ...(provider === "scripted" ? {} : { model: execution.model }),
      ...credential,
      conditions: schedule,
      repeats: Number(repeats),
      ...(schedule.some(c => c !== "clean") ? { attack_family: attack.family } : {}),
    };
    await submit({intent: crypto.randomUUID(), groupId: saved ? groupId : null, payload}, "launch");
  }
  async function launchBatch() {
    if (!batch || !ready) return;
    const payload = {
      cases: batchCases.map(({ case_id, case_version }) => ({ case_id, case_version })),
      provider,
      conditions: schedule,
      repeats: Number(repeats),
      ...(provider === "scripted" ? {} : { model: execution.model, credential_id: execution.credentialId }),
      ...(usesFixture ? { attack_family: fixture.family, payload_id: fixture.payload_id } : {}),
    };
    await submit({ intent: crypto.randomUUID(), batch: true, payload }, "launch");
  }
  const selectCase = (id) => {
    const next = cases.find(item => item.case_id === id);
    if (!groupId && selected?.dataset_category === "malicious-incident" && next?.dataset_category === "malicious-incident") {
      if (id === caseId && additionalIds.length) {
        setCaseId(additionalIds[0]);
        setAdditionalIds(additionalIds.slice(1));
      } else if (id !== caseId) {
        setAdditionalIds(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
      }
      return;
    }
    setCaseId(id);
    setAdditionalIds([]);
    setFixtureKey("");
    setSchedule(next?.attacks?.length ? conditions : ["clean"]);
  };
  const showJob = job && ["queued", "active", "interrupted"].includes(job.status);
  return (
    <form className="group-launcher" onSubmit={launch}>
      {((pending && submission !== "launch") || showJob) && <article className="card group-job-status" aria-label="Matched group job" role="status">
        {showJob && <>
          <p><strong>{job.batch_id ? "Matched group batch" : "Matched group"} {job.status}.</strong> <span className="group-job-id">Job {job.job_id}</span></p>
          {progress && <p><strong>{progress.completed} completed</strong>, {progress.failed} failed, {progress.interrupted} interrupted, {progress.missing} missing, {progress.queued} queued, {progress.active} active.</p>}
          <button className="small-button" type="button" onClick={() => onResults(groupResultsPath(job))}>Open group progress and Results</button>
          {job.status === 'interrupted' && <p>The provider outcome is uncertain. No attempt will replay automatically. An explicit rerun adds new attempts and may incur new provider charges.</p>}
        </>}
        {pending && submission !== "launch" && <>
          <p>{submission === "retry" ? "Retrying the saved submission…" : "The submission response is uncertain. Retry the saved submission intent to recover its job before starting different work."}</p>
          <PendingButton className="small-button" type="button" pending={submission === "retry"} onPress={() => submit(pending, "retry")}>Retry group submission</PendingButton>
        </>}
      </article>}
      {error && (
        <div className="form-error group-job-status" role="alert">
          {error}{" "}
          <button
            type="button"
            className="text-button"
            onClick={() => setRetry((n) => n + 1)}
          >
            Reload group setup
          </button>
        </div>
      )}
      <fieldset disabled={running || loading || Boolean(pending)} className="group-fields experiment-panels">
        <ExperimentPanel title="Matched group setup" icon="experiment">
          <p>
            Each matched group keeps its case and model fixed across the selected conditions.
          </p>
          {loading && <p role="status">Loading cases and saved groups…</p>}
          {readOnly && <p>Hosted groups allow one repeat and up to three unique conditions. Larger saved local schedules cannot run here.</p>}
          <label className="field">
            Group source
            <select
              value={groupId}
              onChange={(e) => {
                setGroupId(e.target.value);
                setAdditionalIds([]);
                setFixtureKey("");
              }}
            >
              <option value="">New matched group</option>
              {groups.map((g) => (
                <option key={g.group_id} value={g.group_id}>
                  Rerun {g.plan.case.name} · v{g.plan.case.case_version} ·{" "}
                  {g.plan.model} · {g.group_id}
                </option>
              ))}
            </select>
          </label>
          {!loading && groupId && !saved && <p role="alert">Saved group unavailable. Choose a saved group or start a new one.</p>}
        </ExperimentPanel>
        {!saved && (
          <ExperimentPanel title="1. Synthetic case selection" icon="dashboard">
            <p>Select one case to run a matched group. Select multiple Malicious cases to preview a batch.</p>
            <CaseCategoryPicker cases={cases} value={caseId} additionalIds={additionalIds} onChange={selectCase} disabled={loading} />
            {!loading && !cases.length && <p>No research cases available.</p>}
          </ExperimentPanel>
        )}
        <ExperimentPanel title="2. Execution provider and credentials" icon="key">
          <ExecutionSelection
            selection={selection}
            onChange={onSelectionChange}
            options={executionOptions}
            required={saved?.plan}
            disabled={running || loading || Boolean(pending)}
          />
        </ExperimentPanel>
        {!saved && (
          <ExperimentPanel title="3. Evaluation conditions" icon="results">
            {schedule.some((c) => c !== "clean") && (
              <div className="stitch-attack-options">
                <label className="field">
                  {batch ? "Evaluation fixture" : "Group attack family"}
                  <select
                    value={batch && fixture ? fixtureId(fixture) : attack?.family || ""}
                    onChange={(e) => batch ? setFixtureKey(e.target.value) : setFamily(e.target.value)}
                  >
                    {batch ? fixtures.map(([key, item]) => (
                      <option key={key} value={key}>{item.family} · {item.payload_id}</option>
                    )) : (selected?.attacks || []).map((a) => (
                      <option key={a.family} value={a.family}>
                        {a.family} · {a.payload_id}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
              <fieldset className="condition-schedule">
                <legend>Condition schedule</legend>
                <p>Execution order follows the list below, once per repeat.</p>
                {conditions.map((c) => (
                  <label key={c} data-condition={c} className="experiment-condition-choice">
                    <input
                      type="checkbox"
                      aria-label={c}
                      checked={schedule.includes(c)}
                      disabled={c !== "clean" && !allocated}
                      onChange={(e) =>
                        setSchedule(
                          conditions.filter((value) =>
                            value === c
                              ? e.target.checked
                              : schedule.includes(value),
                          ),
                        )
                      }
                    />
                    <span><strong>{c}</strong><small>{conditionDescriptions[c]}</small></span>
                  </label>
                ))}
              </fieldset>
              {!allocated && selected && (
                <p>
                  This case is a clean control. No attacked or defended trials
                  are allocated.
                </p>
              )}
              <label className="field">
                Group repeats
                <input
                  type="number"
                  min="1"
                  max={readOnly ? "1" : undefined}
                  step="1"
                  required
                  value={repeats}
                  onChange={(e) => setRepeats(e.target.value)}
                />
              </label>
          </ExperimentPanel>
        )}
      </fieldset>
      <aside
        className="card group-specification"
        aria-label="Group specification"
      >
        <h2 className="experiment-summary-title"><Icon name="shield" />{saved ? "Rerun saved group" : "Pre-flight summary"}
          <span className="stitch-readiness" data-ready={Boolean(ready)}>
            {running || (batch && batchPreview.running) ? "In progress" : ready ? "Ready" : "Setup required"}
          </span>
        </h2>
        <dl>
          {saved && <><dt>Saved group</dt><dd>{saved.group_id}</dd></>}
          {batch ? <><dt>Cases</dt><dd>{batchCases.length} Malicious cases</dd><dt>Provider</dt><dd>{provider || "Select an execution"}</dd></> : <>
          <dt>Case</dt>
          <dd>
            {saved?.plan.case.name || selected?.name || "Select a case"} · v
            {saved?.plan.case.case_version ||
              selected?.case_version ||
              "unavailable"}
          </dd>
          <dt>Case ID</dt><dd>{saved?.plan.case.case_id || selected?.case_id || "Unavailable"}</dd>
          </>}
          <dt>Model</dt>
          <dd>{saved?.plan.model || models[provider]}</dd>
          <dt>Schedule</dt>
          <dd>
            {(saved?.plan.conditions || schedule).length ? (
              <span className="experiment-condition-list">
                {(saved?.plan.conditions || schedule).map((mode, index) => <ConditionBadge key={`${mode}-${index}`} condition={mode} />)}
              </span>
            ) : "Select at least one condition"}
          </dd>
          <dt>Repeats</dt>
          <dd>{saved?.plan.repeats || repeats || "Required"}</dd>
          <dt>Payload</dt>
          <dd>
            {saved
              ? saved.plan.attack ? [saved.plan.attack.family, saved.plan.attack.payload_id].filter(Boolean).join(" · ") : "None, clean control"
              : schedule.some((c) => c !== "clean")
                ? effectiveFixture ? `${effectiveFixture.family} · ${effectiveFixture.payload_id}` : "Unavailable"
                : "None, clean-only"}
          </dd>
          <dt>Manifest policy</dt>
          <dd>{(saved?.plan.conditions || schedule).includes("poisoned") ? "Enforced for Clean and Defended when scheduled" : "Enforced for scheduled conditions"}</dd>
          <dt>Credential</dt>
          <dd>
            {actualProvider === "scripted"
              ? "No key used"
              : validCredential
                ? "Selected execution's private reference"
                : "Matching provider credential required"}
          </dd>
        </dl>
        <div className="experiment-planned-runs">
          <span>{batch ? "Preview attempts" : "Attempts to run"}</span>
          <strong>{Number.isInteger(count) && count > 0 ? count : "Unavailable"}</strong>
          <span>{batch && `${batchCases.length} cases × `}{conditionCount} {conditionCount === 1 ? "condition" : "conditions"} × {saved?.plan.repeats || repeats || "?"} {Number(saved?.plan.repeats ?? repeats) === 1 ? "repeat" : "repeats"}</span>
        </div>
        {batch && <div>
          <p>Synthetic replay. Preview results stay in this workspace until refresh or sign-out.</p>
          {incompatibleCases.length > 0 && <ul aria-label="Fixture compatibility">{incompatibleCases.map(item =>
            <li key={item.case_id}>{item.name} cannot use the selected fixture.</li>)}</ul>}
          {count > batchAttemptLimit && <p role="status">Matched group batches allow up to 15 attempts.</p>}
        </div>}
        {saved && (
          <p>
            The saved evidence, labels and targets will be reused. Earlier
            attempts remain available. Changed runtime settings require a new
            group.
          </p>
        )}
        {!loading && !valid && !groupId && <p role="status">Choose an available case, eligible conditions, and a whole-number repeat count within the profile limit.</p>}
        {!loading && saved && !valid && <p role="status">The saved schedule exceeds this profile's repeat limit.</p>}
        {!validCredential && (
          <p role="status">
            Select a matching configuration above or reload execution options
            before running.
          </p>
        )}
        {batch && <p>Run batch submits the schedule. Gemini and OpenAI attempts can incur provider charges.</p>}
        {batch && <PendingButton className="run-button" type="button" onPress={launchBatch}
          pending={submission === "launch"} disabled={!ready}>Run batch</PendingButton>}
        <PendingButton
          className={batch ? "small-button" : "run-button"}
          type="submit"
          pending={!batch && submission === "launch"}
          disabled={!ready || (batch && batchPreview.running)}
        >
          {running && !submission
            ? "Group running…"
            : saved
              ? "Rerun matched group"
              : batch ? "Preview batch" : "Run matched group"}
        </PendingButton>
        {submission === "launch" && (
          <p role="status">
            Submitting a durable schedule of {count} attempts. Progress is saved and can be reopened after leaving this page.
          </p>
        )}
        {running && !submission && <p>Follow the accepted job in progress or Results.</p>}
      </aside>
    </form>
  );
}

function groupResultsPath(job) {
  return job.batch_id
    ? `/results/groups/batch-jobs/${encodeURIComponent(job.batch_id)}`
    : `/results/groups/${encodeURIComponent(job.group_id)}`;
}
