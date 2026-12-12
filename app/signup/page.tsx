
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignup = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (error) {
        console.error("Signup error:", error);
        setMessage(`登録エラー：${error.message}`);
        return;
      }

      console.log("Signup result:", data);

      setMessage(
        "登録を受け付けました。確認メールをご確認ください。"
      );

    } catch (err) {
      console.error("Unexpected signup error:", err);
      setMessage("通信エラーが発生しました。時間をおいて再度お試しください。");

    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#080808",
        color: "white",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "24px",
      }}
    >
      <form
        onSubmit={handleSignup}
        style={{
          width: "100%",
          maxWidth: "400px",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
        }}
      >
        <h1 style={{ fontSize: "30px", margin: 0 }}>
          hamazon{" "}
          <span style={{ color: "#00a8e0" }}>prime</span>
        </h1>

        <h2>新規会員登録</h2>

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
          パスワード（6文字以上）
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
            style={inputStyle}
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          style={buttonStyle}
        >
          {loading ? "登録中..." : "無料で会員登録"}
        </button>

        {message && (
          <p style={{ color: "#ffffff", lineHeight: 1.6 }}>
            {message}
          </p>
        )}

        <a href="/login" style={{ color: "#00a8e0" }}>
          すでにアカウントをお持ちの方はこちら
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
