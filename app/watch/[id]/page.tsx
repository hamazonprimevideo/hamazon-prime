
"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Video = {
  id: string;
  title: string;
  description: string | null;
  genre: string | null;
  poster_url: string | null;
  video_url: string | null;
  hero_url: string | null;
  published: boolean;
  release_date: string | null;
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
      parsed.hostname === "m.youtube.com"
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

function WatchPageContent() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [video, setVideo] = useState<Video | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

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

      if (!data.published) {
        setErrorMessage("この作品は現在配信されていません。");
        setLoading(false);
        return;
      }

      setVideo(data as Video);
      setLoading(false);
    }

    if (id) {
      loadVideo();
    }

    return () => {
      cancelled = true;
    };
  }, [id, router]);

  if (loading) {
    return (
      <main style={{
        minHeight: "100vh",
        background: "#080808",
        color: "white",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }}>
        読み込み中...
      </main>
    );
  }

  if (errorMessage || !video) {
    return (
      <main style={{
        minHeight: "100vh",
        background: "#080808",
        color: "white",
        padding: 40
      }}>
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
            cursor: "pointer"
          }}
        >
          トップページへ戻る
        </button>
      </main>
    );
  }

  const youtubeId = video.video_url
    ? getYouTubeId(video.video_url)
    : null;

  return (
    <main style={{
      minHeight: "100vh",
      background: "#080808",
      color: "white",
      paddingBottom: 60
    }}>
      <header style={{
        padding: "20px 5%",
        borderBottom: "1px solid #292929",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center"
      }}>
        <button
          onClick={() => router.push("/")}
          style={{
            background: "none",
            border: "none",
            color: "#D6AD55",
            fontSize: 23,
            fontWeight: "bold",
            cursor: "pointer"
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
            cursor: "pointer"
          }}
        >
          戻る
        </button>
      </header>

      <section style={{
        width: "90%",
        maxWidth: 1200,
        margin: "35px auto 0"
      }}>
        <div style={{
          width: "100%",
          aspectRatio: "16 / 9",
          background: "#000",
          borderRadius: 8,
          overflow: "hidden",
          border: "1px solid #333"
        }}>
          {youtubeId ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
              title={video.title}
              style={{
                width: "100%",
                height: "100%",
                border: 0
              }}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <div style={{
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
              textAlign: "center",
              color: "#aaa"
            }}>
              <p>
                この作品には有効なYouTube動画URLが登録されていません。
                管理画面からYouTube URLを登録してください。
              </p>
            </div>
          )}
        </div>

        <div style={{ marginTop: 30 }}>
          {video.genre && (
            <p style={{
              color: "#D6AD55",
              fontSize: 14,
              marginBottom: 10
            }}>
              {video.genre}
            </p>
          )}

          <h1 style={{
            fontSize: 30,
            margin: "0 0 18px"
          }}>
            {video.title}
          </h1>

          {video.description && (
            <p style={{
              color: "#ccc",
              fontSize: 15,
              lineHeight: 1.9,
              whiteSpace: "pre-wrap"
            }}>
              {video.description}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <main style={{
          minHeight: "100vh",
          background: "#080808",
          color: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}>
          読み込み中...
        </main>
      }
    >
      <WatchPageContent />
    </Suspense>
  );
}
