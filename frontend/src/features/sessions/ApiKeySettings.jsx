import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { PasswordInput, PasswordInputControl } from "@ui-sdk/react/password-input";
import React, { useEffect, useRef, useState } from "react";
import { ConfirmationAction } from "../../components/common/ConfirmationAction";
import { PendingButton } from "../../components/common/PendingButton";
import { Icon } from "../../components/common/Ui";

const providers = [
  { id: "gemini", name: "Google Gemini", icon: "sparkles" },
  { id: "openai", name: "OpenAI", icon: "key" },
];

export function ApiKeySettings({
  credentials,
  loading,
  loadError,
  onReload,
  onSave,
  onRevoke,
  chatgptCard,
}) {
  const [draft, setDraft] = useState(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);
  const firstField = useRef(null);
  const draftProvider = draft?.provider;
  const replacement = draft?.credentialId;
  const updating = pending || loading;

  useEffect(() => {
    if (draftProvider) firstField.current?.focus();
  }, [draftProvider, replacement]);

  const edit = (provider, credential) => {
    setNotice(null);
    setDraft({ provider, credentialId: credential?.credential_id, label: credential?.label || "", secret: "" });
  };

  const close = () => {
    setDraft(null);
    setNotice(null);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!draft || updating || !draft.secret.trim()) return;
    const { provider, label, secret, credentialId } = draft;
    setPending(true);
    setNotice(null);
    try {
      await onSave({ provider, label, secret }, credentialId);
      setDraft(null);
      setNotice({ text: credentialId ? "API key replaced." : "API key added." });
    } catch {
      setNotice({ error: true, text: "Could not save the API key. Check the details and try again." });
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="api-key-settings" data-chatgpt={Boolean(chatgptCard)} aria-labelledby="api-keys-heading">
      <h2 id="api-keys-heading">{chatgptCard ? "Model Provider Credentials" : "Model provider API keys"}</h2>
      <p>{chatgptCard
        ? "Manage your Gemini API keys and ChatGPT subscription access."
        : "Use your own key to run investigations with Gemini or OpenAI."}</p>
      {loading && <p role="status">Loading API keys…</p>}
      {loadError && (
        <p role="alert">
          Could not load API keys.{" "}
          <button className="text-button" type="button" onClick={onReload}>Retry</button>
        </p>
      )}
      {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      <div className="provider-grid">
        {providers.filter(({ id }) => !chatgptCard || id !== "openai").map(({ id, name, icon }) => {
          const keys = credentials.filter((credential) => credential.provider === id);
          const editing = draftProvider === id;
          const status = loading ? "Loading" : loadError ? "Status unavailable" :
            keys.length ? `${keys.length} ${keys.length === 1 ? "key" : "keys"} saved` : "No keys saved";
          return (
            <article className="card provider-card" key={id} aria-labelledby={`provider-${id}`}>
              <div className="credential-heading">
                <span className="credential-icon"><Icon name={icon} size={20} /></span>
                <h3 id={`provider-${id}`}>{name}</h3>
                <span className="provider-key-status" data-available={!loading && !loadError && keys.length > 0}>{status}</span>
              </div>
              {keys.length > 0 && (
                <ul className="api-key-list">
                  {keys.map((credential) => {
                    const keyName = credential.label || name;
                    return (
                      <li className="provider-key-row" key={credential.credential_id}>
                        <div className="credential-token">
                          <strong>{credential.label || "API key token"}</strong>
                          <code className="credential-mask">{credential.masked}</code>
                        </div>
                        <div className="settings-actions">
                          <button className="small-button" type="button" disabled={updating || Boolean(draft)}
                            aria-label={`Replace ${keyName}`} onClick={() => edit(id, credential)}>
                            Replace
                          </button>
                          <ConfirmationAction
                            disabled={updating || Boolean(draft)}
                            triggerLabel={`Revoke ${keyName}`}
                            title={`Revoke ${keyName}?`}
                            description="Saved configurations using this key will need another API key."
                            confirmLabel="Revoke API key"
                            errorMessage="Could not revoke the API key. Try again."
                            onConfirm={() => { setNotice(null); return onRevoke(credential.credential_id); }}
                            onSuccess={() => setNotice({ text: "API key revoked." })}
                          >
                            Revoke
                          </ConfirmationAction>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {editing ? (
                <form className="api-key-form" onSubmit={save}>
                  <Field className="field">
                    <FieldLabel>Key label</FieldLabel>
                    <Input ref={replacement ? undefined : firstField} value={draft.label} disabled={pending}
                      onValueChange={label => setDraft(current => ({ ...current, label }))} />
                  </Field>
                  <Field className="field">
                    <FieldLabel>{replacement ? "New API key" : "API key"}</FieldLabel>
                    <PasswordInput required value={draft.secret} disabled={pending}
                      onValueChange={secret => setDraft(current => ({ ...current, secret }))}>
                      <PasswordInputControl ref={replacement ? firstField : undefined} autoComplete="new-password" />
                    </PasswordInput>
                  </Field>
                  <div className="settings-actions">
                    <button className="text-button" type="button" disabled={pending} onClick={close}>Cancel</button>
                    <PendingButton className="run-button" type="submit" pending={pending}
                      disabled={updating || !draft.secret.trim()}>
                      {replacement ? "Replace API key" : "Save API key"}
                    </PendingButton>
                  </div>
                  {pending && <p role="status">Updating API keys…</p>}
                </form>
              ) : (
                <div className="provider-card-footer">
                  <button className="run-button" type="button" disabled={updating || Boolean(draft)}
                    onClick={() => edit(id)}>
                    Add key
                  </button>
                </div>
              )}
            </article>
          );
        })}
        {chatgptCard}
      </div>
    </section>
  );
}
