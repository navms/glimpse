"use client";

import { type FormEvent, useState } from "react";

function safeNext(): string {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("next") || "/";
  if (!requested.startsWith("/") || requested.startsWith("//")) return "/";
  return requested;
}

export default function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!password) {
      setError("请输入密码");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        setError(data.error || "密码不正确");
        setBusy(false);
        return;
      }
      window.location.replace(safeNext());
    } catch {
      setError("无法连接，请重试");
      setBusy(false);
    }
  }

  return (
    <form className="login-form" onSubmit={onSubmit}>
      <label className="login-field">
        <span>密码</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (error) setError("");
          }}
          disabled={busy}
          autoFocus
        />
      </label>

      {error ? (
        <p className="login-error" role="alert">
          {error}
        </p>
      ) : null}

      <button
        className="login-submit"
        type="submit"
        disabled={busy || !password}
      >
        {busy ? "验证中…" : "进入"}
      </button>
    </form>
  );
}
