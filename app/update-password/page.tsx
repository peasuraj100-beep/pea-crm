"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function UpdatePassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    window.location.href = "/";
  }

  return (
    <main className="login card">
      <div className="brand">◈ Call Team CRM</div>
      <h2>Set your password</h2>
      <p className="muted">
        Create a password for your staff account. You will use your invited email
        address and this password each time you sign in.
      </p>
      <form onSubmit={submit}>
        <label>New password</label>
        <input
          className="field"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          style={{ margin: "7px 0 16px" }}
        />
        <label>Confirm password</label>
        <input
          className="field"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          style={{ margin: "7px 0 16px" }}
        />
        <button className="btn" disabled={busy} style={{ width: "100%" }}>
          {busy ? "Saving password…" : "Save password and continue"}
        </button>
      </form>
      {message && <p style={{ color: "#b42318" }}>{message}</p>}
    </main>
  );
}
