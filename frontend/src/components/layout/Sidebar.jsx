import React, { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useContentReadOnly } from "../ContentPolicy";
import { AuthenticatedHeader } from "./AuthenticatedHeader";
import { Icon } from "../common/Ui";
import { workspaceStorage } from "../../utils/workspaceStorage";

const workspaceLabels = {
  activity: "Dashboard",
  dashboard: "Experiment",
  results: "Results",
  sessions: "Settings",
  "research-cases": "Research cases",
  scenarios: "Metadata scenarios",
};

const sidebarPreference = "sidebar-collapsed";

export function Sidebar({
  active,
  onSessions,
  onDashboard,
  onResults,
  onScenarios,
  visible = true,
  user,
  auth,
  onSignedOut,
}) {
  const readOnly = useContentReadOnly();
  const navigationId = useId();
  const storage = workspaceStorage(window.localStorage);
  const [collapsed, setCollapsed] = useState(() => storage.getItem(sidebarPreference) === "true");
  const updateCollapsed = (value) => {
    setCollapsed(value);
    storage.setItem(sidebarPreference, String(value));
  };
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const advancedPage = active === "research-cases" || active === "scenarios";
  async function navigateAdvanced(event, navigate) {
    const fromKeyboard = event.detail === 0;
    await navigate();
    if (fromKeyboard) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) {
          document.querySelector('.advanced-navigation button[aria-current="page"]')?.focus({ preventScroll: true });
        }
      });
    }
  }
  if (!visible) return null;
  return (
    <div className="workspace-chrome" data-collapsed={collapsed}>
      <AuthenticatedHeader
        user={user}
        auth={auth}
        onSignedOut={onSignedOut}
        workspaceLabel={workspaceLabels[active]}
        leadingAction={
          <button type="button" className="workspace-sidebar-toggle"
            aria-expanded={!collapsed} aria-controls={navigationId}
            aria-label={toggleLabel} title={toggleLabel} onClick={() => updateCollapsed(!collapsed)}>
            <Icon name="sidebar" size={18} />
          </button>
        }
      />
      <nav id={navigationId} className="workspace-navigation" aria-label="Workspace navigation">
        <Link to="/activity" activeOptions={{ exact: true }} title="Dashboard"><Icon name="dashboard" /><span className="workspace-nav-label">Dashboard</span></Link>
        <button
          title="Experiment"
          aria-current={active === "dashboard" ? "page" : undefined}
          onClick={onDashboard}
        >
          <Icon name="experiment" /><span className="workspace-nav-label">Experiment</span>
        </button>
        <button
          title="Results"
          aria-current={active === "results" ? "page" : undefined}
          onClick={onResults}
        >
          <Icon name="results" /><span className="workspace-nav-label">Results</span>
        </button>
        <details className="advanced-navigation" open={advancedPage || undefined}>
          <summary title="Advanced" onClick={(event) => {
            if (advancedPage) {
              event.preventDefault();
              if (collapsed) updateCollapsed(false);
            } else if (collapsed) {
              event.preventDefault();
              event.currentTarget.parentElement.open = true;
              updateCollapsed(false);
            }
          }}>
            <Icon name="menu" /><span className="workspace-nav-label">Advanced</span>
          </summary>
          <button aria-current={active === "research-cases" ? "page" : undefined} onClick={(event) => navigateAdvanced(event, () => onDashboard("/research-cases"))}>
            {readOnly ? "MCP research cases" : "MCP research case authoring"}
          </button>
          <button
            aria-current={active === "scenarios" ? "page" : undefined}
            onClick={(event) => navigateAdvanced(event, onScenarios)}
          >
            Metadata scenarios (YAML)
          </button>
        </details>
        {onSessions && (
          <button type="button" title="Settings" aria-current={active === "sessions" ? "page" : undefined} onClick={onSessions}>
            <Icon name="settings" /><span className="workspace-nav-label">Settings</span>
          </button>
        )}
      </nav>
    </div>
  );
}
