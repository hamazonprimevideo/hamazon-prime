
"use client";

import { Suspense, useEffect, useState } from "react";
import WatchTracker from "./WatchTracker";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Video = {
  id: string;
  title: string;
  description: string | null;
  genre: string | null;
  content_type: string | null;
  poster_url: string | null;
  video_url: string | null;
  trailer_url: string | null;
  hero_url: string | null;
  detail_image_url: string | null;
  detail_image_url_2: string | null;
  cast: string | null;
  staff: string | null;
  duration_seconds: number | null;
  published: boolean;
  release_date: string | null;
};

type Review = {
  id: string;
  video_id: string;
  user_id: string;
  nickname: string | null;
  rating: number;
  comment: string;
  gender: string;
  created_at: string;
  updated_at: string;
};

function getYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());

    if (parsed.hostname === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (
      parsed.hostname === "www.youtube.com" ||
      parsed.hostname === "youtube.com" ||
      parsed.hostname === "m.youtube.com" ||
      parsed.hostname === "www.youtube-nocookie.com"
    ) {
      let id: string | null = null;

      if (parsed.pathname === "/watch") {
        id = parsed.searchParams.get("v");
      } else {
        const match = parsed.pathname.match(
          /^\/(?:embed|shorts)\/([^/]+)/
        );
        id = match?.[1] ?? null;
      }

      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }

    return null;
  } catch {
    return null;
  }
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function StarDisplay({ rating }: { rating: number }) {
  const safeRating = Math.max(0, Math.min(5, rating));

  return (
    <span style={{ display: "inline-flex", color: "#555", letterSpacing: 2 }}>
      {[1, 2, 3, 4, 5].map((star) => {
        const fill = Math.max(0, Math.min(1, safeRating - star + 1)) * 100;
        return (
          <span key={star} style={{
            background: `linear-gradient(90deg, #D6AD55 ${fill}%, #555 ${fill}%)`,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}>★</span>
        );
      })}
    </span>
  );
}

function WatchPageContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const trailerMode = searchParams.get("trailer") === "1";
  const id = params.id as string;

  const [video, setVideo] = useState<Video | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [showPlayer, setShowPlayer] = useState(false);

  const [userId, setUserId] = useState("");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewLoading, setReviewLoading] = useState(true);

  const [nickname, setNickname] = useState("");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [gender, setGender] = useState("男性");

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewMessage, setReviewMessage] = useState("");

  async function loadReviews(videoId: string) {
    setReviewLoading(true);

    const { data, error } = await supabase
      .from("video_reviews")
      .select("*")
      .eq("video_id", videoId)
      .order("created_at", { ascending: false });

    if (error) {
      setReviewMessage("レビューを読み込めませんでした。");
      setReviewLoading(false);
      return;
    }

    setReviews((data || []) as Review[]);
    setReviewLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadVideo() {
      setLoading(true);
      setErrorMessage("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);

      const { data, error } = await supabase
        .from("videos")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data) {
        setErrorMessage("作品が見つかりませんでした。");
        setLoading(false);
        return;
      }

      setVideo(data as Video);
      if (trailerMode) setShowPlayer(true);
      setLoading(false);

      const { data: reviewData, error: reviewError } =
        await supabase
          .from("video_reviews")
          .select("*")
          .eq("video_id", id)
          .order("created_at", { ascending: false });

      if (cancelled) return;

      if (reviewError) {
        setReviewMessage("レビューを読み込めませんでした。");
      } else {
        const loadedReviews = (reviewData || []) as Review[];
        setReviews(loadedReviews);

        const ownReview = loadedReviews.find(
          (review) => review.user_id === user.id
        );

        if (ownReview) {
          setNickname(ownReview.nickname || "");
          setRating(ownReview.rating);
          setComment(ownReview.comment);
          setGender(ownReview.gender);
        }
      }

      setReviewLoading(false);
    }

    if (id) {
      loadVideo();
    }

    return () => {
      cancelled = true;
    };
  }, [id, router, trailerMode]);

  async function submitReview() {
    setReviewMessage("");

    const cleanNickname = nickname.trim();
    const cleanComment = comment.trim();

    if (!cleanNickname) {
      setReviewMessage("ニックネームを入力してください。");
      return;
    }

    if (cleanNickname.length > 20) {
      setReviewMessage("ニックネームは20文字以内で入力してください。");
      return;
    }

    if (rating < 1 || rating > 5) {
      setReviewMessage("作品の評価を星で選択してください。");
      return;
    }

    if (cleanComment.length > 1000) {
      setReviewMessage("感想は1,000文字以内で入力してください。");
      return;
    }

    if (!userId || !video) {
      setReviewMessage("ログイン状態を確認できませんでした。");
      return;
    }

    setSaving(true);

    const { error } = await supabase
      .from("video_reviews")
      .upsert(
        {
          video_id: video.id,
          user_id: userId,
          nickname: cleanNickname,
          rating,
          comment: cleanComment,
          review_text: cleanComment,
          gender,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "video_id,user_id",
        }
      );

    setSaving(false);

    if (error) {
      setReviewMessage(`投稿に失敗しました：${error.message}`);
      return;
    }

    setEditing(false);
    setReviewMessage("レビューを保存しました。");
    await loadReviews(video.id);
  }

  async function deleteReview() {
    if (!video || !userId) return;

    const confirmed = window.confirm(
      "このレビューを削除しますか？"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("video_reviews")
      .delete()
      .eq("video_id", video.id)
      .eq("user_id", userId);

    if (error) {
      setReviewMessage("レビューを削除できませんでした。");
      return;
    }

    setNickname("");
    setRating(0);
    setComment("");
    setGender("男性");
    setEditing(false);
    setReviewMessage("レビューを削除しました。");

    await loadReviews(video.id);
  }

  if (loading) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#080808",
          color: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        読み込み中...
      </main>
    );
  }

  if (errorMessage || !video) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#080808",
          color: "white",
          padding: 40,
        }}
      >
        <p style={{ color: "#D6AD55" }}>
          {errorMessage || "作品を表示できません。"}
        </p>

        <button
          onClick={() => router.push("/")}
          style={{
            padding: "12px 20px",
            background: "#D6AD55",
            color: "#111",
            border: "none",
            borderRadius: 5,
            cursor: "pointer",
          }}
        >
          トップページへ戻る
        </button>
      </main>
    );
  }

  const youtubeId = getYouTubeId(
    trailerMode ? (video.trailer_url || "") : (video.video_url || "")
  );

  const ownReview = reviews.find(
    (review) => review.user_id === userId
  );

  const averageRating =
    reviews.length > 0
      ? reviews.reduce((total, review) => total + review.rating, 0) /
        reviews.length
      : 0;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#080808",
        color: "white",
        paddingBottom: 60,
      }}
    >
      <header
        style={{
          padding: "20px 5%",
          borderBottom: "1px solid #292929",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <button
          onClick={() => router.push("/")}
          style={{
            background: "none",
            border: "none",
            color: "#D6AD55",
            fontSize: 23,
            fontWeight: "bold",
            cursor: "pointer",
          }}
        >
          hamazon <span style={{ color: "#D6AD55" }}>prime</span>
        </button>

        <button
          onClick={() => router.push("/")}
          style={{
            background: "none",
            border: "1px solid #555",
            color: "white",
            padding: "9px 15px",
            borderRadius: 5,
            cursor: "pointer",
          }}
        >
          戻る
        </button>
      </header>

      <section
        style={{
          width: "90%",
          maxWidth: 1200,
          margin: "35px auto 0",
        }}
      >
        {!showPlayer ? (
          <>
            <div style={{ width: "100%", minHeight: 360, aspectRatio: "16 / 9", position: "relative", overflow: "hidden", borderRadius: 8, border: "1px solid #333", background: "#171717", backgroundImage: video.hero_url || video.detail_image_url || video.detail_image_url_2 || video.poster_url ? `linear-gradient(90deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.22) 48%, rgba(0,0,0,0.62) 100%), url("${video.hero_url || video.detail_image_url || video.detail_image_url_2 || video.poster_url}")` : "linear-gradient(135deg, #28231a, #080808)", backgroundSize: "cover", backgroundPosition: "center" }}>
              <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "minmax(0, 0.9fr) minmax(0, 1.1fr)", alignItems: "end", gap: "clamp(12px, 2vw, 26px)", padding: "clamp(16px, 4vw, 48px)", boxSizing: "border-box" }}>
                <div style={{ minWidth: 0 }}>
                  <p style={{ color: "#D6AD55", fontSize: "clamp(10px, 1.5vw, 14px)", margin: "0 0 10px" }}>{[video.content_type, video.genre].filter(Boolean).join(" ｜ ") || "hamazon prime ORIGINAL"}{video.duration_seconds ? ` ｜ ${Math.floor(video.duration_seconds / 60)}分` : ""}</p>
                  <h1 style={{ fontSize: "clamp(22px, 4vw, 48px)", lineHeight: 1.2, margin: "0 0 18px", overflowWrap: "anywhere" }}>{video.title}</h1>
                  {video.published ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      <button type="button" onClick={() => { router.replace(`/watch/${video.id}`); setShowPlayer(true); }} style={{ width: "fit-content", padding: "clamp(9px, 1.5vw, 14px) clamp(12px, 2.5vw, 30px)", background: "linear-gradient(135deg, #F5D98F 0%, #D6AD55 52%, #B9822D 100%)", color: "#17110A", border: "1px solid rgba(255,235,180,0.8)", borderRadius: 7, fontSize: "clamp(11px, 1.4vw, 16px)", fontWeight: 800, letterSpacing: "0.04em", cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.45)" }}><span aria-hidden="true" style={{ display: "inline-block", width: 0, height: 0, borderTop: "7px solid transparent", borderBottom: "7px solid transparent", borderLeft: "11px solid #17110A", marginRight: 9, verticalAlign: "middle" }} />視聴する</button>
                      {video.trailer_url && <button type="button" onClick={() => { router.replace(`/watch/${video.id}?trailer=1`); setShowPlayer(true); }} style={{ width: "fit-content", padding: "clamp(9px, 1.5vw, 14px) clamp(12px, 2.5vw, 22px)", background: "rgba(12,12,12,0.82)", color: "#fff", border: "1px solid #aaa", borderRadius: 7, fontSize: "clamp(11px, 1.4vw, 15px)", fontWeight: 700, cursor: "pointer" }}><span aria-hidden="true" style={{ display: "inline-block", width: 0, height: 0, borderTop: "6px solid transparent", borderBottom: "6px solid transparent", borderLeft: "9px solid #fff", marginRight: 8, verticalAlign: "middle" }} />予告編を再生</button>}
                    </div>
                  ) : (
                    <p style={{ display: "inline-block", margin: 0, padding: "10px 15px", borderRadius: 6, background: "rgba(0,0,0,0.68)", border: "1px solid rgba(214,173,85,0.55)", color: "#D6AD55", fontSize: 13, fontWeight: 700 }}>
                      {video.release_date ? `配信開始：${new Date(video.release_date).toLocaleDateString("ja-JP")}` : "まもなく配信開始"}
                    </p>
                  )}
                </div>
                {video.description && <p style={{ minWidth: 0, maxHeight: "100%", overflowY: "auto", color: "#fff", fontSize: "clamp(10px, 1.35vw, 15px)", lineHeight: 1.65, whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0 }}>{video.description}</p>}
              </div>
            </div>
            {video.detail_image_url ? (
              <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", marginTop: 30, borderRadius: 8, overflow: "hidden", background: "#171717" }}>
                <img src={video.detail_image_url} alt={video.title + " 詳細画像"} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />
                {(video.cast || video.staff) && (
                  <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", overflowY: "auto", padding: "clamp(7px, 2.5vw, 28px)", background: "linear-gradient(0deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.48) 58%, rgba(0,0,0,0.02) 100%)", boxSizing: "border-box" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "clamp(6px, 2vw, 16px)", width: "100%", minWidth: 0 }}>
                      {video.cast && <div><h2 style={{ color: "#D6AD55", fontSize: "clamp(10px, 2.8vw, 18px)", lineHeight: 1.2, margin: "0 0 4px", overflowWrap: "anywhere" }}>CAST / キャスト</h2><p style={{ color: "#fff", lineHeight: 1.35, whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "break-word", margin: 0, fontSize: "clamp(9px, 2.35vw, 14px)" }}>{video.cast}</p></div>}
                      {video.staff && <div><h2 style={{ color: "#D6AD55", fontSize: "clamp(10px, 2.8vw, 18px)", lineHeight: 1.2, margin: "0 0 4px", overflowWrap: "anywhere" }}>STAFF / スタッフ</h2><p style={{ color: "#fff", lineHeight: 1.35, whiteSpace: "pre-wrap", overflowWrap: "anywhere", wordBreak: "break-word", margin: 0, fontSize: "clamp(9px, 2.35vw, 14px)" }}>{video.staff}</p></div>}
                    </div>
                  </div>
                )}
              </div>
            ) : (video.cast || video.staff) ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 22, marginTop: 30, padding: "22px 0" }}>
                {video.cast && <div><h2 style={{ color: "#D6AD55", fontSize: 19 }}>CAST / キャスト</h2><p style={{ color: "#fff", whiteSpace: "pre-wrap" }}>{video.cast}</p></div>}
                {video.staff && <div><h2 style={{ color: "#D6AD55", fontSize: 19 }}>STAFF / スタッフ</h2><p style={{ color: "#fff", whiteSpace: "pre-wrap" }}>{video.staff}</p></div>}
              </div>
            ) : null}
          </>
        ) : (
          <><button type="button" onClick={() => { setShowPlayer(false); if (trailerMode) router.replace(`/watch/${video.id}`); }} style={{ marginBottom: 14, padding: "9px 16px", background: "#191919", color: "#D6AD55", border: "1px solid #555", borderRadius: 5, cursor: "pointer" }}>← 作品詳細に戻る</button><div style={{ width: "100%", background: "#000", borderRadius: 8, overflow: "hidden", border: "1px solid #333", aspectRatio: "16 / 9" }}>{youtubeId ? (trailerMode ? <iframe title={video.title + " 予告編"} src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen style={{ display: "block", width: "100%", height: "100%", minHeight: 260, border: 0 }} /> : <WatchTracker databaseVideoId={video.id} youtubeVideoId={youtubeId} userId={userId} />) : <div style={{ minHeight: 260, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, textAlign: "center", color: "#aaa" }}>{trailerMode ? "予告編URLが登録されていません。" : "この作品には有効なYouTube動画URLが登録されていません。管理画面からYouTube URLを登録してください。"}</div>}</div><h1 style={{ fontSize: 26, marginTop: 20 }}>{video.title}{trailerMode ? "｜予告編" : ""}</h1></>
        )}

        {/* レビュー */}
        <section
          style={{
            marginTop: 65,
            borderTop: "1px solid #333",
            paddingTop: 35,
          }}
        >
          <h2
            style={{
              fontSize: 25,
              marginBottom: 20,
            }}
          >
            レビュー
          </h2>

          <div
            style={{
              background: "#151515",
              border: "1px solid #333",
              borderRadius: 10,
              padding: 22,
              marginBottom: 35,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 15,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  color: "#D6AD55",
                  fontSize: 32,
                  fontWeight: "bold",
                }}
              >
                {reviews.length > 0
                  ? averageRating.toFixed(1)
                  : "—"}
              </span>

              <div>
                <StarDisplay rating={averageRating} />
                <p
                  style={{
                    color: "#999",
                    fontSize: 13,
                    margin: "5px 0 0",
                  }}
                >
                  {reviews.length}件のレビュー
                </p>
              </div>
            </div>
          </div>

          <div
            style={{
              background: "#151515",
              border: "1px solid #333",
              borderRadius: 10,
              padding: 22,
              marginBottom: 35,
            }}
          >
            <h3
              style={{
                fontSize: 19,
                marginTop: 0,
                marginBottom: 20,
              }}
            >
              {ownReview ? "あなたのレビュー" : "レビューを投稿する"}
            </h3>

            <label
              style={{
                display: "block",
                color: "#ccc",
                marginBottom: 9,
                fontSize: 14,
              }}
            >
              ニックネーム（20文字以内）
            </label>

            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={20}
              placeholder="表示する名前を入力"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: 13,
                background: "#080808",
                border: "1px solid #555",
                borderRadius: 6,
                color: "white",
                fontSize: 15,
                marginBottom: 20,
              }}
            />

            <label
              style={{
                display: "block",
                color: "#ccc",
                marginBottom: 9,
                fontSize: 14,
              }}
            >
              性別
            </label>

            <div
              style={{
                display: "flex",
                gap: 10,
                marginBottom: 22,
              }}
            >
              {["男性", "女性"].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setGender(value)}
                  style={{
                    padding: "10px 24px",
                    borderRadius: 6,
                    border:
                      gender === value
                        ? "1px solid #D6AD55"
                        : "1px solid #555",
                    background:
                      gender === value ? "#D6AD55" : "#080808",
                    color: gender === value ? "#111" : "white",
                    cursor: "pointer",
                  }}
                >
                  {value}
                </button>
              ))}
            </div>

            <label
              style={{
                display: "block",
                color: "#ccc",
                marginBottom: 9,
                fontSize: 14,
              }}
            >
              作品の評価
            </label>

            <div style={{ marginBottom: 22 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                <span style={{ fontSize: 34, lineHeight: 1 }}>
                  <StarDisplay rating={rating} />
                </span>
                <strong style={{ color: "#D6AD55", fontSize: 19 }}>
                  {rating > 0 ? rating.toFixed(1) : "未選択"} <span style={{ color: "#888", fontSize: 13 }}>/ 5.0</span>
                </strong>
              </div>
              <input
                type="range"
                min="0"
                max="5"
                step="0.1"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                aria-label="作品の評価（0.1刻み）"
                style={{ width: "min(100%, 420px)", accentColor: "#D6AD55", cursor: "pointer" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", width: "min(100%, 420px)", color: "#888", fontSize: 12 }}>
                <span>未選択</span><span>5.0</span>
              </div>
              <p style={{ color: "#888", fontSize: 12, margin: "8px 0 0" }}>スライダーで0.1刻みの評価を選べます。</p>
            </div>

            <label
              style={{
                display: "block",
                color: "#ccc",
                marginBottom: 9,
                fontSize: 14,
              }}
            >
              感想（任意・1,000文字以内）
            </label>

            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              rows={6}
              placeholder="感想は入力しなくても投稿できます。"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: 13,
                background: "#080808",
                border: "1px solid #555",
                borderRadius: 6,
                color: "white",
                fontSize: 15,
                lineHeight: 1.7,
                resize: "vertical",
                marginBottom: 8,
              }}
            />

            <p
              style={{
                color: "#888",
                textAlign: "right",
                fontSize: 12,
                marginTop: 0,
              }}
            >
              {comment.length} / 1000文字
            </p>

            {reviewMessage && (
              <p
                style={{
                  color: "#D6AD55",
                  fontSize: 14,
                  marginTop: 15,
                }}
              >
                {reviewMessage}
              </p>
            )}

            <div
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                marginTop: 15,
              }}
            >
              <button
                type="button"
                onClick={submitReview}
                disabled={saving}
                style={{
                  padding: "13px 28px",
                  background: "#D6AD55",
                  color: "#111",
                  border: "none",
                  borderRadius: 6,
                  fontWeight: "bold",
                  cursor: saving ? "wait" : "pointer",
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving
                  ? "保存中..."
                  : ownReview
                    ? "レビューを更新する"
                    : "レビューを投稿する"}
              </button>

              {ownReview && (
                <button
                  type="button"
                  onClick={deleteReview}
                  style={{
                    padding: "13px 22px",
                    background: "transparent",
                    color: "#ccc",
                    border: "1px solid #666",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                >
                  レビューを削除
                </button>
              )}
            </div>
          </div>

          <h3
            style={{
              fontSize: 19,
              marginBottom: 20,
            }}
          >
            みんなのレビュー
          </h3>

          {reviewLoading ? (
            <p style={{ color: "#999" }}>
              レビューを読み込み中...
            </p>
          ) : reviews.length === 0 ? (
            <p
              style={{
                color: "#999",
                padding: "20px 0",
              }}
            >
              まだレビューはありません。最初のレビューを投稿してみましょう。
            </p>
          ) : (
            <div>
              {reviews.map((review) => (
                <article
                  key={review.id}
                  style={{
                    borderBottom: "1px solid #333",
                    padding: "22px 0",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <strong style={{ fontSize: 16 }}>
                        {review.nickname || "ニックネーム未設定"}
                      </strong>

                      <span
                        style={{
                          color: "#999",
                          fontSize: 12,
                          border: "1px solid #555",
                          borderRadius: 20,
                          padding: "3px 9px",
                        }}
                      >
                        {review.gender}
                      </span>

                      {review.user_id === userId && (
                        <span
                          style={{
                            color: "#D6AD55",
                            fontSize: 12,
                          }}
                        >
                          あなたのレビュー
                        </span>
                      )}
                    </div>

                    <span
                      style={{
                        color: "#888",
                        fontSize: 12,
                      }}
                    >
                      {formatDate(review.created_at)}
                    </span>
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <StarDisplay rating={review.rating} />
                  </div>

                  {review.comment?.trim() && (
                    <p
                      style={{
                        color: "#ddd",
                        fontSize: 15,
                        lineHeight: 1.9,
                        whiteSpace: "pre-wrap",
                        marginBottom: 0,
                      }}
                    >
                      {review.comment}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100vh",
            background: "#080808",
            color: "white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          読み込み中...
        </main>
      }
    >
      <WatchPageContent />
    </Suspense>
  );
}
