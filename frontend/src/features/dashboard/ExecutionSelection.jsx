import React, { useEffect, useMemo, useState } from "react";
import { workspaceStorage } from "../../utils/workspaceStorage";
import { loadSessions } from "../../utils/sessions";
import {
  executionModels,
  resolveExecution,
} from "../../utils/executionSelection";

export function useExecutionOptions(runner) {
  const storage = useMemo(() => workspaceStorage(window.localStorage), []);
  const [configurations, setConfigurations] = useState(() =>
    loadSessions(storage),
  );
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setConfigurations(loadSessions(storage));
    setCredentials([]);
    setLoading(true);
    setError("");
    runner
      .listCredentials()
      .then((items) => {
        if (active) setCredentials(items);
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
  }, [runner, revision]);
  return {
    configurations,
    credentials,
    loading,
    error,
    reload: () => setRevision((n) => n + 1),
  };
}

export function ExecutionSelection({
  selection,
  onChange,
  options,
  required,
  disabled = false,
}) {
  const execution = resolveExecution(
    selection,
    options.configurations,
    options.credentials,
    required,
  );
  const credential = options.credentials.find(
    (c) => c.credential_id === execution.credentialId,
  );
  const offlineOnly = required?.provider === "scripted";
  const value = offlineOnly ? "scripted" : selection;
  const providerChoice = options.configurations.find(c =>
    resolveExecution(`config:${c.id}`, options.configurations, options.credentials).valid,
  ) || options.configurations[0];
  return (
    <section className="execution-selection" aria-label="Execution selection">
      {required && (
        <p>
          Saved group model: {required.provider} · {required.model}. The rerun
          keeps this model.
        </p>
      )}
      {!required && (
        <div className="stitch-runtime-grid" role="group" aria-label="Execution runtime">
          <button type="button" disabled={disabled} aria-pressed={value === "scripted"} onClick={() => onChange("scripted")}>
            <strong>Scripted offline</strong><span>Deterministic local execution. No API key required.</span>
          </button>
          {providerChoice ? (
            <button type="button" disabled={disabled} aria-pressed={value !== "scripted"}
              onClick={() => { if (value === "scripted") onChange(`config:${providerChoice.id}`); }}>
              <strong>Provider and model execution</strong><span>Uses the selected model and matching saved credential.</span>
            </button>
          ) : (
            <div><strong>Provider and model execution</strong><span>Save an execution configuration in Settings to use a provider.</span></div>
          )}
        </div>
      )}
      <div className="stitch-execution-details">
        <label className="field">
          <span>Execution model and credential</span>
          <select
            value={value}
            disabled={disabled || offlineOnly}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="scripted" disabled={Boolean(required && !offlineOnly)}>
              Scripted offline · no key
            </option>
            {!offlineOnly &&
              options.configurations.map((c) => (
                <option
                  key={c.id}
                  value={`config:${c.id}`}
                  disabled={Boolean(required && c.model !== required.provider)}
                >
                  {c.name} ·{" "}
                  {required?.provider === c.model
                    ? required.model
                    : executionModels[c.model] || c.model}{" "}
                  · {c.credentialId ? "saved credential" : "no credential"}
                </option>
              ))}
            {!offlineOnly &&
              selection !== "scripted" &&
              !options.configurations.some(
                (c) => `config:${c.id}` === selection,
              ) && (
                <option value={selection}>
                  Configuration no longer available
                </option>
              )}
          </select>
        </label>
        <div className="stitch-credential-state">
          <span>Saved credential state</span>
          <strong>{execution.provider === "scripted" ? "No API key used." : options.loading
            ? "Loading saved credential references…"
            : execution.valid
              ? `${execution.model} · Credential: ${credential?.label || "Saved reference"}${credential?.masked ? ` · ${credential.masked}` : ""}`
              : `Matching ${execution.provider || "provider"} credential required`}</strong>
        </div>
      </div>
      {execution.provider !== "scripted" && !execution.valid && !options.loading && (
        <p>Select a configuration with a current matching credential.</p>
      )}
      {options.error && execution.provider !== "scripted" && (
        <p role="alert">{options.error}</p>
      )}
      <div className="execution-recovery">
        <a className="text-button" href="/settings">Manage keys in Settings</a>
        <button
          type="button"
          className="text-button"
          disabled={disabled || options.loading}
          onClick={options.reload}
        >
          Reload execution options
        </button>
      </div>
    </section>
  );
}
