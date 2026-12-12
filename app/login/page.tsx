
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    window.location.href = "/";
  };

  return (
    <main style={{
      minHeight: "100vh",
      background: "#080808",
      color: "white",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      padding: "24px",
    }}>
      <form onSubmit={handleLogin} style={{
        width: "100%",
        maxWidth: "400px",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}>
        <h1 style={{ fontSize: "30px", margin: 0 }}>
          hamazon <span style={{ color: "#00a8e0" }}>prime</span>
        </h1>

        <h2>ログイン</h2>

        <label>
          メールアドレス
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={inputStyle}
          />
        </label>

        <label>
          パスワード
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={inputStyle}
          />
        </label>

        <button type="submit" disabled={loading} style={buttonStyle}>
          {loading ? "ログイン中..." : "ログイン"}
        </button>

        {message && <p>{message}</p>}

        <a href="/signup" style={{ color: "#00a8e0" }}>
          新規会員登録はこちら
        </a>
      </form>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "14px",
  marginTop: "8px",
  background: "#202020",
  color: "white",
  border: "1px solid #555",
  borderRadius: "6px",
};

const buttonStyle: React.CSSProperties = {
  padding: "15px",
  background: "#00a8e0",
  color: "white",
  border: "none",
  borderRadius: "6px",
  fontWeight: "bold",
  cursor: "pointer",
};
