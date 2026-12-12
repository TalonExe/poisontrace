import { Radio, RadioGroup } from "@ui-sdk/react/radio";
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
  const providerOptions = [
    ...options.credentials.filter(c => ["gemini", "openai"].includes(c.provider)).map(c => ({
      value: `credential:${c.credential_id}`,
      provider: c.provider,
      label: c.kind === "chatgpt-plan"
        ? `ChatGPT · ${c.label || "Connected account"}`
        : `${c.label || (c.provider === "gemini" ? "Gemini" : "OpenAI")} · ${c.masked || "saved key"}`,
    })),
    ...options.configurations.map(c => ({
      value: `config:${c.id}`,
      provider: c.model,
      label: `${c.name} · ${c.credentialId ? "saved credential" : "no credential"}`,
    })),
  ];
  const providerChoice = providerOptions.find(option =>
    resolveExecution(option.value, options.configurations, options.credentials).valid,
  ) || providerOptions[0];
  return (
    <section className="execution-selection" aria-label="Execution selection">
      {credential?.kind === "chatgpt-plan" && (
        <p>Using ChatGPT plan. <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">Manage usage</a></p>
      )}
      {required && (
        <p>
          Saved group model: {required.provider} · {required.model}. The rerun
          keeps this model.
        </p>
      )}
      {!required && (
        <RadioGroup className="stitch-runtime-grid" aria-label="Execution runtime"
          value={value === "scripted" ? "scripted" : "provider"}
          onValueChange={runtime => onChange(runtime === "scripted" ? "scripted" : providerChoice.value)}>
          <Radio value="scripted" disabled={disabled}>
            <strong>Scripted offline</strong><span>Deterministic local execution. No API key required.</span>
          </Radio>
          {providerChoice ? (
            <Radio value="provider" disabled={disabled}
              onClick={() => { if (value !== "scripted" && !execution.valid) onChange(providerChoice.value); }}>
              <strong>Provider and model execution</strong><span>Uses the selected model and matching saved credential.</span>
            </Radio>
          ) : (
            <div><strong>Provider and model execution</strong><span>Save an API key in Settings to use a provider.</span></div>
          )}
        </RadioGroup>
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
              providerOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={Boolean(required && option.provider !== required.provider)}
                >
                  {option.label} ·{" "}
                  {required?.provider === option.provider
                    ? required.model
                    : executionModels[option.provider] || option.provider}
                </option>
              ))}
            {!offlineOnly &&
              selection !== "scripted" &&
              !providerOptions.some((option) => option.value === selection) && (
                <option value={selection}>
                  {selection.startsWith("credential:") ? "Saved key no longer available" : "Configuration no longer available"}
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
        <p>Select a current key for this provider.</p>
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
