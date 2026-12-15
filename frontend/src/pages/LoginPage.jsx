import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input";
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
          <span className="login-mark"><Icon name="experiment" size={22} /></span>
          <div>
            <strong>Litmus</strong>
            <small>Evidence dashboard</small>
          </div>
        </div>
        <div className="login-copy">
          <h1>Sign in to Litmus</h1>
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
            <PasswordInput className="login-passcode" value={passcode} onValueChange={setPasscode} required>
              <PasswordInputControl autoComplete="current-password" placeholder="Enter your passcode" />
              <PasswordInputToggle className="login-passcode-toggle" aria-label="Show password" />
            </PasswordInput>
          </Field>
          {status === "invalid" && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button
            type="submit"
            className="login-button"
            disabled={status === "loading"}
          >
            {status === "loading" ? "Checking access…" : "Sign in"}
          </Button>
        </form>
      </div>
    </main>
  );
}
