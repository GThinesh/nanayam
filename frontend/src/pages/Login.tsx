import { useId, useState, type FormEvent } from "react";
import { ApiError } from "../api/client";
import { useAuth } from "../state/AuthProvider";

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Could not reach the server. Try again.";
}

export function Login() {
  const { state, login, setup } = useAuth();
  const isSetup = state.status === "setup";
  const ids = useId();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmation) {
        setError("Passwords do not match.");
        return;
      }
    }

    setSaving(true);
    try {
      if (isSetup) {
        await setup(password);
      } else {
        await login(password);
      }
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby={`${ids}-title`}>
        <div className="auth-brand">
          <img className="auth-mark" src="/nanayam-icon.svg" alt="" />
          <h1 id={`${ids}-title`}>நாணயம்</h1>
        </div>
        <p className="auth-lede">
          {isSetup
            ? "First run. Choose the password for this vault."
            : "One password, one ledger. Sign in to continue."}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor={`${ids}-password`}>Password</label>
            <input
              id={`${ids}-password`}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isSetup ? "new-password" : "current-password"}
              minLength={isSetup ? 8 : undefined}
              required
              autoFocus
            />
          </div>

          {isSetup ? (
            <div className="field">
              <label htmlFor={`${ids}-confirmation`}>Confirm password</label>
              <input
                id={`${ids}-confirmation`}
                type="password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <span className="field-hint">At least 8 characters.</span>
            </div>
          ) : null}

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}

          <button className="btn primary" type="submit" disabled={saving}>
            {saving ? "Please wait…" : isSetup ? "Set password" : "Sign in"}
          </button>
        </form>

        {isSetup ? (
          <p className="auth-note">
            There is no registration screen. This password is the only key to the vault and is
            stored only as a hash.
          </p>
        ) : null}
      </section>
    </main>
  );
}
