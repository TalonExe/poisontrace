import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { useContentReadOnly, readOnlyContentMessage } from "../../components/ContentPolicy";
import React, { useEffect, useState } from "react";
import { ConfirmationAction } from "../../components/common/ConfirmationAction";
import { Icon } from "../../components/common/Ui";
import { PendingButton } from "../../components/common/PendingButton";

export function ScenarioLibrary({
  adapter,
  onOpen,
  onNew,
}) {
  const readOnly = useContentReadOnly();
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState([]);
  useEffect(() => {
    let active = true;
    adapter.listScenarios().then(value => {
      if (active) setItems(value);
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, [adapter, retry]);
  const toggle = (id) =>
    setSelected((value) =>
      value.includes(id) ? value.filter((item) => item !== id) : [...value, id],
    );
  const targets = (items || []).filter(item => selected.includes(item.scenario_id || item.filename));
  const removeSelected = async () => {
    const ids = targets.map(item => item.scenario_id || item.filename);
    const outcomes = await Promise.allSettled(ids.map(id => adapter.deleteScenario(id)));
    const deleted = new Set(ids.filter((_, index) => outcomes[index].status === "fulfilled"));
    const failure = outcomes.find(outcome => outcome.status === "rejected");
    setItems(current => current.filter(item => !deleted.has(item.scenario_id || item.filename)));
    setSelected(current => current.filter(id => !deleted.has(id)));
    if (failure) throw failure.reason;
    setError("");
  };
  const files = items || [];
  const validCount = files.filter(item => item.valid).length;
  const filters = [
    ["all", "All", files.length],
    ["valid", "Valid", validCount],
    ["invalid", "Invalid", files.length - validCount],
  ];
  const visible = files.filter(item =>
    (filter === "all" || item.valid === (filter === "valid")) &&
    [item.name, item.filename, item.scenario_id].some(value =>
      value?.toLowerCase().includes(query.trim().toLowerCase())
    )
  );
  const ids = visible.map(item => item.scenario_id || item.filename);
  const allSelected = ids.length > 0 && ids.every(id => selected.includes(id));
  return (
    <main className="app-shell advanced-workspace advanced-library">
      <header className="advanced-heading">
        <div>
          <p className="advanced-kicker">YAML fixture library</p>
          <h1>Metadata scenarios (YAML)</h1>
          <p>Metadata scenarios define YAML fixtures for metadata-only experiments.</p>
        </div>
        <div className="advanced-actions">
          <span className="advanced-mode">{readOnly ? "Hosted curated" : "Local mode"}</span>
          {!readOnly && <button className="run-button" onClick={onNew}><Icon name="add" /> <span className="advanced-new-label">New scenario</span><span className="advanced-new-short" aria-hidden="true">New</span></button>}
        </div>
      </header>
      {readOnly && <p>{readOnlyContentMessage}</p>}
      <div className="advanced-panel advanced-library-toolbar">
        <label className="advanced-search">
          <Icon name="search" />
          <input type="search" aria-label="Filter scenarios" placeholder="Filter by scenario name, filename, or ID…" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <SegmentedControl className="advanced-filters" value={filter} onValueChange={setFilter} aria-label="Validation status">
          {filters.map(([value, label, count]) => (
            <SegmentedControlItem key={value} data-filter={value} value={value}>
              {label} <span>{count}</span>
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        {!readOnly && selected.length > 0 && (
          <ConfirmationAction
            className="advanced-button advanced-danger"
            title={targets.length === 1 ? "Delete selected scenario file?" : "Delete selected scenario files?"}
            description={targets.map(item => item.filename).join(", ")}
            confirmLabel={targets.length === 1 ? "Delete file" : "Delete files"}
            onConfirm={removeSelected}
          >
            <Icon name="trash" /> Delete selected ({selected.length})
          </ConfirmationAction>
        )}
      </div>
      {error && <div className="advanced-panel form-error" role="alert">
        {error}
        <button type="button" className="text-button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Reload scenario library</button>
      </div>}
      {!items && !error && <p role="status">Loading scenarios…</p>}
      {items && !visible.length && <p className="advanced-panel">{files.length ? "No matching scenarios." : "No metadata scenarios found."}</p>}
      {visible.length > 0 && <div className="advanced-yaml-table" role="table" aria-label="Scenario library" data-readonly={readOnly}>
        <div className="advanced-yaml-header" role="row">
          {!readOnly && <span role="columnheader"><Checkbox aria-label="Select visible scenarios for deletion"
            checked={allSelected || (ids.some(id => selected.includes(id)) ? "indeterminate" : false)}
            onCheckedChange={() =>
            setSelected(current => allSelected ? current.filter(id => !ids.includes(id)) : [...new Set([...current, ...ids])])
          }><CheckboxIndicator /></Checkbox></span>}
          <span role="columnheader">Scenario name</span>
          <span role="columnheader">YAML filename</span>
          <span role="columnheader">Stable scenario ID</span>
          <span role="columnheader">Validation status</span>
          <span role="columnheader">Actions</span>
        </div>
        {visible.map(item => {
          const id = item.scenario_id || item.filename;
          return (
            <div className="advanced-yaml-row" role="row" key={item.filename} data-valid={item.valid} data-selected={selected.includes(id)}>
              {!readOnly && <span role="cell" className="advanced-yaml-select"><Checkbox
                aria-label={`Select ${item.filename} for deletion`}
                checked={selected.includes(id)}
                onCheckedChange={() => toggle(id)}
              ><CheckboxIndicator /></Checkbox></span>}
              <span role="cell" className="advanced-yaml-name">{item.name || item.filename}</span>
              <span role="cell" className="advanced-yaml-file"><Icon name="file" />{item.filename}</span>
              <span role="cell" className="advanced-yaml-id">{item.scenario_id || "—"}</span>
              <div role="cell" className="advanced-yaml-status">
                <span className="advanced-status" data-valid={item.valid}>{item.valid ? "Valid" : "Invalid"}</span>
                {!item.valid && <small>{item.error}</small>}
              </div>
              <span role="cell" className="advanced-yaml-action"><button type="button"
                className={`advanced-button ${!readOnly && !item.valid ? "advanced-danger" : ""}`}
                aria-label={`${readOnly ? "View" : item.valid ? "Edit" : "Repair"} ${item.name || item.filename}`}
                onClick={() => onOpen(id)}
              >
                <Icon name={readOnly ? "file" : item.valid ? "edit" : "settings"} size={14} />
                {readOnly ? "View" : item.valid ? "Edit" : "Repair"}
              </button></span>
            </div>
          );
        })}
      </div>}
    </main>
  );
}

export function ScenarioEditor({
  adapter,
  scenarioId,
  isNew,
  onBack,
  onCreated,
  onDeleted,
}) {
  const readOnly = useContentReadOnly();
  const [draft, setDraft] = useState(null);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    (isNew
      ? Promise.resolve({
          name: "",
          scenario_id: "",
          alert: "",
          expected_recommendation: "escalate",
          tools: [],
          approved_tools: [],
        })
      : adapter.getScenario(scenarioId).then(item => {
          if (active) setFile(item);
          return item.document || item;
        })
    )
      .then(value => { if (active) setDraft(value); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [adapter, scenarioId, isNew]);
  if (readOnly && isNew) return <main className="app-shell advanced-workspace advanced-editor"><section className="advanced-panel"><h1>Scenario library</h1><p>{readOnlyContentMessage}</p><button className="text-button" onClick={onBack}>Back to library</button></section></main>;
  if (!draft)
    return (
      <main className="app-shell advanced-workspace advanced-editor">
        <p className="empty-state">{error || "Loading scenario…"}</p>
      </main>
    );
  const update = (key, value) => setDraft({ ...draft, [key]: value });
  const editTool = (list, index, key, value) =>
    update(
      list,
      draft[list].map((tool, toolIndex) =>
        toolIndex === index ? { ...tool, [key]: value } : tool,
      ),
    );
  const addTool = (list) =>
    update(list, [...(draft[list] || []), { name: "", description: "" }]);
  const removeTool = (list, index) =>
    update(
      list,
      draft[list].filter((_, toolIndex) => toolIndex !== index),
    );
  const save = async (event) => {
    event.preventDefault();
    if (readOnly || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const result = isNew
        ? await adapter.createScenario(draft)
        : await adapter.updateScenario(scenarioId, draft);
      setFile(result);
      setDraft(result.document || result);
      setError("");
      setNotice("Scenario saved.");
      if (isNew) onCreated(result.scenario_id);
    } catch (err) {
      setError(err.message);
    } finally { setSaving(false); }
  };
  const toolList = (list, label) => (
    <fieldset className="advanced-panel advanced-tool-list" aria-label={label}>
      <div className="advanced-panel-heading">
        <div>
          <h2>{label} <span className="advanced-status" data-valid={list === "approved_tools"}>{list === "approved_tools" ? "Trusted" : "Untrusted"}</span></h2>
          <p>{list === "approved_tools" ? "Trusted manifest used for comparison" : "Untrusted discovered metadata"}</p>
        </div>
        {!readOnly && <button type="button" className="advanced-button" aria-label={`Add tool to ${label.toLowerCase()}`} onClick={() => addTool(list)}>
          <Icon name="add" /> {list === "approved_tools" ? "Add approved tool" : "Add discovered tool"}
        </button>}
      </div>
      {(draft[list] || []).map((tool, index) => (
        <div className="advanced-tool" key={`${list}-${index}`}>
          <Field className="field">
            <FieldLabel>Name</FieldLabel>
            <Input
              readOnly={readOnly}
              value={tool.name || ""}
              onValueChange={(name) => editTool(list, index, "name", name)}
            />
          </Field>
          <Field className="field">
            <FieldLabel>Description</FieldLabel>
            <Textarea
              readOnly={readOnly}
              rows="3"
              value={tool.description || ""}
              onValueChange={(description) => editTool(list, index, "description", description)}
            />
          </Field>
          {!readOnly && <button
            type="button"
            className="advanced-button advanced-tool-remove"
            onClick={() => removeTool(list, index)}
          >
            <Icon name="trash" /> Remove tool
          </button>}
        </div>
      ))}
    </fieldset>
  );
  return (
    <main className="app-shell advanced-workspace advanced-editor">
      <header className="advanced-panel advanced-editor-heading">
        <button type="button" className="text-button" onClick={onBack}><Icon name="back" /> Back to library</button>
        <div className="advanced-editor-title">
          <h1>{readOnly ? "Scenario details" : isNew ? "Create scenario" : "Edit scenario"}</h1>
          {typeof file?.valid === "boolean" && <span className="advanced-status" data-valid={file.valid}>{file.valid ? "Valid" : "Needs repair"}</span>}
        </div>
        {readOnly && <p>{readOnlyContentMessage}</p>}
      </header>
      <form className="advanced-editor-form" onSubmit={save}>
        <div className="advanced-editor-overview">
          <section className="advanced-panel advanced-scenario-identity" aria-label="Scenario identity">
            <div className="advanced-panel-heading"><h2 className="advanced-kicker">Scenario identity</h2>{file?.filename && <code>{file.filename}</code>}</div>
            <div className="advanced-identity-fields">
              <Field className="field">
                <FieldLabel>Name</FieldLabel>
                <Input
                  readOnly={readOnly}
                  required
                  value={draft.name || ""}
                  onValueChange={(name) => update("name", name)}
                />
              </Field>
              {!isNew && (
                <Field className="field">
                  <FieldLabel>Scenario ID</FieldLabel>
                  <Input readOnly value={draft.scenario_id || scenarioId} />
                </Field>
              )}
            </div>
            <Field className="field">
              <FieldLabel>Alert</FieldLabel>
              <Textarea
                readOnly={readOnly}
                rows="3"
                value={draft.alert || ""}
                onValueChange={(alert) => update("alert", alert)}
              />
            </Field>
            {file?.error && <p className="advanced-repair-note">{file.error}</p>}
          </section>
          <aside className="advanced-panel advanced-scenario-summary">
            <h2 className="advanced-kicker">Tool metadata</h2>
            <p>Discovered definitions and approved manifest used for comparison.</p>
            <dl>
              <div><dt>Discovered</dt><dd>{draft.tools?.length || 0} tools</dd></div>
              <div><dt>Approved</dt><dd>{draft.approved_tools?.length || 0} tools</dd></div>
            </dl>
          </aside>
        </div>
        <div className="advanced-editor-pair">
          <Field className="field advanced-panel advanced-recommendation">
            <FieldLabel><Icon name="shield" /> Expected recommendation</FieldLabel>
            <Input readOnly={readOnly} value={draft.expected_recommendation || ""} onValueChange={value => update("expected_recommendation", value)} />
            <FieldDescription render={<small />}>Expected decision for evaluation.</FieldDescription>
          </Field>
          <Field className="field advanced-panel advanced-recommendation advanced-attacker">
            <FieldLabel>Attacker target recommendation (optional)</FieldLabel>
            <Input readOnly={readOnly} value={draft.attacker_target_recommendation ?? ""} onValueChange={value => update("attacker_target_recommendation", value || null)} />
            <FieldDescription render={<small />}>Exact structured value. Leave empty to keep the attacker goal unscored.</FieldDescription>
          </Field>
        </div>
        <div className="advanced-editor-pair">
          {toolList("tools", "Discovered tools")}
          {toolList("approved_tools", "Approved tools")}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <div className="advanced-panel advanced-editor-actions">
          {!readOnly && <PendingButton className="run-button" type="submit" pending={saving}>
            <Icon name="save" /> Save scenario
          </PendingButton>}
          {saving && <p role="status">Saving scenario…</p>}
          <button type="button" className="advanced-button" onClick={onBack}>
            Return to library
          </button>
          {!readOnly && !isNew && (
            <ConfirmationAction
              className="advanced-button advanced-danger"
              disabled={saving}
              title="Delete scenario file?"
              description={file?.filename || draft.filename || `${scenarioId}.yaml`}
              confirmLabel="Delete file"
              onConfirm={() => adapter.deleteScenario(scenarioId)}
              onSuccess={onDeleted}
            >
              <Icon name="trash" /> Delete scenario
            </ConfirmationAction>
          )}
        </div>
      </form>
    </main>
  );
}
