import React, { useEffect, useState } from "react";
import { getThemePreference, saveThemePreference } from "../../app/theme";
import { ApiKeySettings } from "./ApiKeySettings";
import { Sidebar } from "../../components/layout/Sidebar";
import "../../components/layout/layout.css";

export function SessionWorkspace({
  onSignOut,
  onScenarios,
  onResults,
  onDashboard,
  auth,
  user,
  runner = { listCredentials: async () => [] },
}) {
  const [theme, setTheme] = useState(getThemePreference);
  const [credentials, setCredentials] = useState([]);
  const [credentialsLoading, setCredentialsLoading] = useState(true);
  const [credentialsError, setCredentialsError] = useState(false);
  const [credentialAttempt, setCredentialAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setCredentialsLoading(true);
    setCredentialsError(false);
    runner
      .listCredentials()
      .then((items) => {
        if (active) setCredentials(items);
      })
      .catch(() => {
        if (active) setCredentialsError(true);
      })
      .finally(() => {
        if (active) setCredentialsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runner, credentialAttempt]);
  const saveCredential = async (values, replacement) => {
    const saved = replacement
      ? await runner.replaceCredential(replacement, values)
      : await runner.saveCredential(values);
    setCredentials((current) =>
      replacement
        ? current.map((item) =>
            item.credential_id === replacement ? saved : item,
          )
        : [...current, saved],
    );
  };
  const revokeCredential = async (credentialId) => {
    await runner.revokeCredential(credentialId);
    setCredentials((current) =>
      current.filter((item) => item.credential_id !== credentialId),
    );
  };
  return (
    <main className="session-shell">
      <Sidebar
        active="sessions"
        user={user}
        auth={auth}
        onSignedOut={onSignOut}
        onSessions={() => {}}
        onDashboard={onDashboard}
        onResults={onResults}
        onScenarios={onScenarios}
      />
      <section className="session-heading">
        <div>
          <h1>Settings</h1>
          <p>Manage your theme and model provider API keys.</p>
        </div>
      </section>
      <section className="card theme-settings" aria-labelledby="appearance-heading">
        <div>
          <h2 id="appearance-heading">Appearance</h2>
          <p id="theme-description">System follows your device's appearance.</p>
        </div>
        <label className="field">
          <span>Theme</span>
          <select
            value={theme}
            aria-describedby="theme-description"
            onChange={(event) => {
              const preference = event.target.value;
              setTheme(preference);
              saveThemePreference(preference);
            }}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </section>
      <ApiKeySettings
        credentials={credentials}
        loading={credentialsLoading}
        loadError={credentialsError}
        onReload={() => setCredentialAttempt((attempt) => attempt + 1)}
        onSave={saveCredential}
        onRevoke={revokeCredential}
      />
      <footer>Litmus</footer>
    </main>
  );
}
