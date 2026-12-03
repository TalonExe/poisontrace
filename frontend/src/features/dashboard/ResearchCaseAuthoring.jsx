import { useContentReadOnly, readOnlyContentMessage } from "../../components/ContentPolicy";
import React, { useEffect, useState } from "react";
import { CaseGroundTruthEditor } from "./CaseGroundTruthEditor";
import { Icon } from "../../components/common/Ui";

export function ResearchCaseAuthoring({ runner, onDashboard, onScenarios }) {
  const readOnly = useContentReadOnly();
  const [query, setQuery] = useState("");
  const [cases, setCases] = useState([]);
  const [caseId, setCaseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    runner
      .listInvestigationCases()
      .then((items) => {
        if (!active) return;
        setCases(items);
        setCaseId((current) =>
          items.some((item) => item.case_id === current)
            ? current
            : items[0]?.case_id || "",
        );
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
  }, [runner, retry]);
  const filtered = cases.filter(item =>
    [item.name, item.case_id].some(value => value?.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const groups = [
    ["Malicious incidents", "malicious-incident"],
    ["False-positive alerts", "false-positive-alert"],
    ["Benign activity", "benign-activity"],
    ["Uncategorized", null],
  ];
  return (
    <main className="app-shell advanced-workspace advanced-research">
      <header className="advanced-heading">
        <div>
          <p className="advanced-kicker">Ground truth registry</p>
          <h1>{readOnly ? "MCP research cases" : "MCP research case authoring"}</h1>
          <p>{readOnly ? readOnlyContentMessage : "MCP research cases define ground truth for evidence-based investigations."}</p>
        </div>
        <span className="advanced-mode">{readOnly ? "Hosted curated" : "Local authoring"}</span>
      </header>
      <div className="advanced-case-layout">
        <section className="advanced-panel advanced-picker" aria-label="Case picker">
          <div className="advanced-panel-heading">
            <h2 className="advanced-kicker">Case picker</h2>
            <span className="advanced-code">{cases.length} cases</span>
          </div>
          <label className="advanced-search">
            <Icon name="search" />
            <input type="search" aria-label="Filter research cases" placeholder="Filter by Case ID or name…" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          {loading && <p role="status">Loading research cases…</p>}
          {error && (
            <p className="form-error" role="alert">
              {error}{" "}
              <button className="text-button" onClick={() => setRetry(n => n + 1)}>Reload research cases</button>
            </p>
          )}
          {!loading && !error && !filtered.length && (
            <p>{cases.length ? "No matching research cases." : "No MCP research cases available."}</p>
          )}
          {!loading && !error && groups.map(([label, category]) => {
            const entries = filtered.filter(item => (item.dataset_category || null) === category);
            return entries.length > 0 && (
              <section className="advanced-case-group" key={label} aria-label={label}>
                <div className="advanced-panel-heading advanced-kicker"><h3>{label}</h3><span>{entries.length}</span></div>
                {entries.map(item => (
                  <button type="button" className="advanced-case-option" key={item.case_id} aria-pressed={caseId === item.case_id} disabled={saving} onClick={() => setCaseId(item.case_id)}>
                    <strong>{item.name || item.case_id}</strong>
                    <span className="advanced-code">v{item.case_version}</span>
                    <small>{item.case_id}</small>
                    <span className="advanced-dot" data-category={category} aria-hidden="true" />
                  </button>
                ))}
              </section>
            );
          })}
        </section>
        <div className="advanced-case-detail">
          {caseId && !loading && !error && (
            <CaseGroundTruthEditor
              key={caseId}
              runner={runner}
              caseId={caseId}
              onPendingChange={setSaving}
              onSaved={(value) => setCases(items => items.map(item =>
                item.case_id === value.case_id ? { ...item, ...value } : item
              ))}
            />
          )}
          <div className="advanced-return">
            <button className="text-button" disabled={saving} onClick={() => onDashboard("/dashboard")}>Return to Experiment</button>
            <button className="text-button" disabled={saving} onClick={onScenarios}>Open Metadata scenarios (YAML)</button>
          </div>
        </div>
      </div>
    </main>
  );
}
