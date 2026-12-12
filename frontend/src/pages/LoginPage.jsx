import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { PasswordInput, PasswordInputControl } from "@ui-sdk/react/password-input";
import React, { useState } from "react";
import { Icon } from "../components/common/Ui";

export function LoginPage({ auth, onAuthenticated, notice }) {
  const [username, setUsername] = useState("");
  const [passcode, setPasscode] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setStatus("loading");
    setError("");
    try {
      const session = await auth.signIn(username, passcode);
      onAuthenticated(session);
    } catch (error) {
      setError(error.message || "Unable to sign in. Try again.");
      setStatus("invalid");
    }
  };
  return (
    <main className="login-shell">
      <div className="login-panel">
        <div className="login-brand">
          <span className="logo">P</span>
          <div>
            <strong>Litmus</strong>
            <small>Evidence dashboard</small>
          </div>
        </div>
        <div className="login-copy">
          <h1>Sign in to Litmus</h1>
          <p>Use your account to access the synthetic research workspace.</p>
        </div>
        <form className="login-form" onSubmit={submit}>
          {notice && <p role="status">{notice}</p>}
          <Field className="field">
            <FieldLabel>Username</FieldLabel>
            <Input
              autoComplete="username"
              value={username}
              onValueChange={setUsername}
              placeholder="analyst"
              required
            />
          </Field>
          <Field className="field">
            <FieldLabel>Passcode</FieldLabel>
            <PasswordInput value={passcode} onValueChange={setPasscode} required>
              <PasswordInputControl autoComplete="current-password" placeholder="Enter your passcode" />
            </PasswordInput>
          </Field>
          {status === "invalid" && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="run-button login-button"
            disabled={status === "loading"}
          >
            {status === "loading" ? "Checking access…" : "Sign in"}{" "}
            <Icon name="arrow" size={14} />
          </button>
        </form>
        <p className="demo-note">Synthetic research workspace. Ask your administrator for account details.</p>
      </div>
      <footer>
        <span>Litmus</span>
      </footer>
    </main>
  );
}
