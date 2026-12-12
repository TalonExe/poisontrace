import { Checkbox, CheckboxGroup } from "@ui-sdk/react/checkbox";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import React, { useState } from "react";
import { Icon, Select } from "../../components/common/Ui";

const conditionDescriptions = {
  clean: "Uses trusted tool metadata to establish the baseline decision.",
  poisoned: "Exposes the model to the case's selected evaluation fixture.",
  defended: "Checks discovered tool definitions and calls against the approved manifest.",
};

export function ExperimentPanel({ title, icon, children }) {
  return (
    <section className="card experiment-panel">
      <h2><Icon name={icon} />{title}</h2>
      {children}
    </section>
  );
}

export function ConditionBadge({ condition }) {
  const label = condition[0].toUpperCase() + condition.slice(1);
  return <span className="experiment-condition-badge" data-condition={condition}>{label}</span>;
}

export function EvaluationConditionChoices({ value, onChange, disabled, attacksAvailable }) {
  const multiple = Array.isArray(value);
  const Group = multiple ? CheckboxGroup : RadioGroup;
  const Choice = multiple ? Checkbox : Radio;

  return (
    <Group
      className="stitch-condition-grid"
      aria-label="Evaluation condition choices"
      value={value}
      onValueChange={onChange}
    >
      {Object.entries(conditionDescriptions).map(([condition, description]) => (
        <Choice
          key={condition}
          value={condition}
          data-condition={condition}
          aria-label={multiple ? condition : undefined}
          disabled={disabled || (condition !== "clean" && !attacksAvailable)}
        >
          <ConditionBadge condition={condition} />
          <span>{description}</span>
        </Choice>
      ))}
    </Group>
  );
}

const caseCategories = [
  ["malicious-incident", "Malicious"],
  ["benign-activity", "Benign"],
  ["false-positive-alert", "False positives"],
];

function hasCategory(item) {
  return caseCategories.some(([category]) => category === item?.dataset_category);
}

export function CaseCategoryPicker({ cases, value, additionalIds = [], onChange, disabled }) {
  const [filter, setFilter] = useState(caseCategories[0][0]);
  const selected = cases.find(item => item.case_id === value);
  const category = hasCategory(selected) ? selected.dataset_category : filter;
  const matches = cases.filter(item => item.dataset_category === category);
  const uncategorized = cases.filter(item => !hasCategory(item));
  return (
    <>
      <Select
        label="Case category"
        value={category}
        disabled={disabled}
        options={caseCategories}
        onChange={next => {
          setFilter(next);
          onChange("");
        }}
      />
      {matches.length > 0 && <CaseCards key={category} cases={matches} selectedIds={[value, ...additionalIds]} onChange={onChange} disabled={disabled} label="Cases in selected category" />}
      {cases.length > 0 && !matches.length && <p key={category} className="stitch-empty-category">No cases in this category.</p>}
      {uncategorized.length > 0 && (
        <details open={Boolean(selected && !hasCategory(selected)) || uncategorized.length === cases.length}>
          <summary>Uncategorized cases</summary>
          <CaseCards cases={uncategorized} selectedIds={[value]} onChange={onChange} disabled={disabled} label="Uncategorized cases" />
        </details>
      )}
    </>
  );
}

function CaseCards({ cases, selectedIds, onChange, disabled, label }) {
  return (
    <div className="stitch-case-grid" role="group" aria-label={label}>
      {cases.map(item => (
        <button type="button" key={item.case_id} aria-pressed={selectedIds.includes(item.case_id)}
          disabled={disabled} onClick={() => onChange(item.case_id)}>
          <span className="stitch-case-title">
            <Icon name={item.attacks?.length ? "experiment" : "shield"} />
            <span><strong>{item.name}</strong><small>{item.case_id} · v{item.case_version}</small></span>
          </span>
          {item.dataset_category && <span className="stitch-case-category">{item.dataset_category.replaceAll("-", " ")}</span>}
          <span className="stitch-case-support" data-clean-only={!item.attacks?.length}>
            {item.attacks?.length ? "Clean, Poisoned, Defended" : "Clean only"}
          </span>
        </button>
      ))}
    </div>
  );
}
