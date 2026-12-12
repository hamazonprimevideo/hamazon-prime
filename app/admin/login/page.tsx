
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ADMIN_UID = "57cf9367-a6ad-4578-a1de-ded40646d8c2";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage("ログインできませんでした。入力内容を確認してください。");
      setLoading(false);
      return;
    }

    if (data.user.id !== ADMIN_UID) {
      await supabase.auth.signOut();
      setMessage("このアカウントには管理者権限がありません。");
      setLoading(false);
      return;
    }

    router.replace("/admin");
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: "#080808",
      color: "white",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
      fontFamily: "Arial, sans-serif"
    }}>
      <form
        onSubmit={handleLogin}
        style={{
          width: "100%",
          maxWidth: 420,
          padding: 30,
          background: "#111",
          border: "1px solid #78633c",
          borderRadius: 10,
          display: "grid",
          gap: 20
        }}
      >
        <h1 style={{ color: "#D6AD55", margin: 0 }}>
          hamazon prime
        </h1>

        <h2 style={{ margin: 0 }}>管理者ログイン</h2>

        <label>
          メールアドレス
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            autoComplete="username"
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              padding: 13,
              marginTop: 8,
              background: "#191b22",
              color: "white",
              border: "1px solid #444",
              borderRadius: 5
            }}
          />
        </label>

        <label>
          パスワード
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              padding: 13,
              marginTop: 8,
              background: "#191b22",
              color: "white",
              border: "1px solid #444",
              borderRadius: 5
            }}
          />
        </label>

        {message && (
          <p style={{ color: "#ff7777", margin: 0 }}>{message}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            padding: 15,
            background: "#D6AD55",
            color: "#111",
            border: "none",
            borderRadius: 5,
            fontWeight: "bold",
            cursor: "pointer"
          }}
        >
          {loading ? "確認中..." : "ログイン"}
        </button>
      </form>
    </main>
  );
}
