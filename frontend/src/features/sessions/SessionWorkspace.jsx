import React, { useEffect, useState } from "react";
import { getThemePreference, saveThemePreference } from "../../app/theme";
import { ApiKeySettings } from "./ApiKeySettings";
import { ChatGPTProviderCard } from "./ChatGPTProviderCard";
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
  const [chatgptAvailable, setChatgptAvailable] = useState(false);
  const [chatgptSettingsUrl, setChatgptSettingsUrl] = useState(null);
  const [chatgptPending, setChatgptPending] = useState(false);
  const [chatgptNotice, setChatgptNotice] = useState(null);
  useEffect(() => {
    let active = true;
    runner.chatgptAvailability?.().then(({ available, settings_url }) => {
      if (!active) return;
      setChatgptAvailable(Boolean(available));
      setChatgptSettingsUrl(settings_url ?? null);
    }).catch(() => {
      if (active) setChatgptAvailable(false);
    });
    return () => { active = false; };
  }, [runner]);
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
  const connectChatGPT = async (id) => {
    setChatgptPending(true);
    setChatgptNotice(null);
    try {
      const { authorization_url: url } = await runner.connectChatGPT(id);
      window.location.assign(url);
    } catch (error) {
      setChatgptNotice(error.message || "Could not start ChatGPT sign-in.");
      setChatgptPending(false);
    }
  };
  const disconnectChatGPT = async (id) => {
    setChatgptPending(true);
    setChatgptNotice(null);
    try {
      const result = await runner.disconnectChatGPT(id);
      setCredentials((items) => items.filter((item) => item.credential_id !== id));
      if (!result.remote_revocation_confirmed) {
        setChatgptNotice("Disconnected here. You can also remove access in ChatGPT Settings.");
      }
    } catch {
      setChatgptNotice("Could not disconnect ChatGPT.");
    } finally {
      setChatgptPending(false);
    }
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
          <p>{chatgptAvailable
            ? "Manage your theme and model provider connections."
            : "Manage your theme and model provider API keys."}</p>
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
        credentials={credentials.filter((item) => item.kind !== "chatgpt-plan")}
        chatgptCard={chatgptAvailable && (
          <ChatGPTProviderCard
            connections={credentials.filter((item) => item.kind === "chatgpt-plan")}
            loading={credentialsLoading}
            loadError={credentialsError}
            settingsUrl={chatgptSettingsUrl}
            pending={chatgptPending}
            notice={chatgptNotice}
            onConnect={connectChatGPT}
            onDisconnect={disconnectChatGPT}
          />
        )}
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
