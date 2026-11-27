import type { Metadata } from "next";

import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Glimpse · 登录",
  description: "输入访问密码。",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="login">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-mark" aria-hidden="true">
          G
        </div>
        <h1 id="login-title">Glimpse</h1>
        <p className="login-hint">输入访问密码</p>
        <LoginForm />
        <p className="login-note">只在你信任的家里 WiFi 或手机热点下可用。</p>
      </section>
    </main>
  );
}
