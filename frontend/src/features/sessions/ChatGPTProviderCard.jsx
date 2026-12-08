import React from "react";
import { Icon } from "../../components/common/Ui";
import "./chatgpt-provider.css";

export function ChatGPTProviderCard({
  connections, loading, loadError, settingsUrl, pending, notice, onConnect, onDisconnect,
}) {
  const connected = connections.length > 0;
  const ready = !loading && !loadError;
  const canManage = ready && !settingsUrl && !pending;

  return (
    <article className="chatgpt-provider" aria-labelledby="openai-chatgpt-heading" data-connected={ready && connected}>
      <header className="chatgpt-provider-header">
        <div className="chatgpt-provider-brand">
          <span className="chatgpt-provider-icon"><Icon name="psychology" size={22} /></span>
          <div>
            <div className="chatgpt-provider-name">
              <h3 id="openai-chatgpt-heading">OpenAI</h3>
            </div>
            <div className="chatgpt-provider-caption">ChatGPT subscription</div>
          </div>
        </div>
      </header>

      <div className="chatgpt-provider-auth">
        <div className="chatgpt-provider-label">
        </div>
        {ready && connected ? connections.map((connection) => (
          <div className="chatgpt-provider-account" key={connection.credential_id}>
            <div className="chatgpt-provider-identity">
              <Icon name="shield" size={20} />
              <div>
                <strong>{connection.label || "ChatGPT"}</strong>
                <div className="chatgpt-provider-caption">ChatGPT subscription connected</div>
              </div>
            </div>
            {!settingsUrl && (
              <button className="chatgpt-provider-button chatgpt-provider-disconnect" type="button"
                disabled={!canManage} onClick={() => onDisconnect(connection.credential_id)}>
                <Icon name="logout" /> Disconnect
              </button>
            )}
          </div>
        )) : (
          <div className="chatgpt-provider-account">
            <div className="chatgpt-provider-identity">
              <Icon name="account-circle" size={20} />
              <div>
                <strong>Sign in with ChatGPT</strong>
                <div className="chatgpt-provider-caption">Use your Plus, Pro, or Team subscription</div>
              </div>
            </div>
            {!settingsUrl && (
              <button className="chatgpt-provider-button" type="button" disabled={!canManage}
                onClick={() => onConnect()}>
                <Icon name="login" /> Log in with ChatGPT
              </button>
            )}
          </div>
        )}
        {settingsUrl && (
          <div className="chatgpt-provider-local">
            <a className="chatgpt-provider-button" href={settingsUrl}>
              <Icon name="login" /> Open local Settings to connect ChatGPT
            </a>
            <span className="chatgpt-provider-caption">Sign in again at that address if prompted.</span>
          </div>
        )}
        {ready && connected && !settingsUrl && (
          <div className="chatgpt-provider-actions">
            {connections.map((connection) => (
              <button className="text-button" type="button" key={connection.credential_id} disabled={!canManage}
                aria-label={connections.length > 1 ? `Reconnect ${connection.label || "ChatGPT"}` : undefined}
                onClick={() => onConnect(connection.credential_id)}>
                {connections.length > 1 ? `Reconnect ${connection.label || "ChatGPT"}` : "Reconnect"}
              </button>
            ))}
            <button className="text-button" type="button" disabled={!canManage} onClick={() => onConnect()}>
              Add account
            </button>
          </div>
        )}
        {pending && <div className="chatgpt-provider-caption" role="status">Updating ChatGPT connection…</div>}
        {notice && <div className="chatgpt-provider-caption" role="status">{notice}</div>}
      </div>
    </article>
  );
}
