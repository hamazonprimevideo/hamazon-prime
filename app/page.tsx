
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Video = {
  id: string;
  title: string;
  description: string | null;
  genre: string | null;
  director: string | null;
  poster_url: string | null;
  video_url: string | null;
  hero_url: string | null;
  published: boolean;
  is_featured: boolean;
  release_date: string | null;
  duration_seconds: number | null;
};

type Progress = {
  video_id: string;
  watched_seconds: number;
  updated_at: string;
};

export default function Home() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [featured, setFeatured] = useState<Video | null>(null);
  const [myList, setMyList] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("すべて");
  const [loading, setLoading] = useState(true);
  const [showIntro, setShowIntro] = useState(true);
  const [introLeaving, setIntroLeaving] = useState(false);

  const gold = "#D6AD55";

  useEffect(() => {
    const leaveTimer = window.setTimeout(() => setIntroLeaving(true), 4500);
    const removeTimer = window.setTimeout(() => setShowIntro(false), 5100);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  useEffect(() => {
    const loadVideos = async () => {
      const { data: userData } = await supabase.auth.getUser();
      const currentUser = userData.user;

      if (currentUser) setUserId(currentUser.id);

      const { data: videoData, error: videoError } = await supabase
        .from("videos")
        .select("*")
        .or("published.eq.true,is_featured.eq.true")
        .order("created_at", { ascending: false });

      if (videoError) {
        console.error("作品の取得に失敗しました:", videoError);
        setLoading(false);
        return;
      }

      const allVideos = (videoData || []) as Video[];
      setVideos(allVideos.filter((video) => video.published));

      const featuredVideo = allVideos.find((video) => video.is_featured);
      setFeatured(featuredVideo || null);

      if (currentUser) {
        const { data: listData, error: listError } = await supabase
          .from("my_list")
          .select("video_id")
          .eq("user_id", currentUser.id);

        if (listError) {
          console.error("マイリストの取得に失敗しました:", listError);
        } else {
          setMyList((listData || []).map((item) => item.video_id));
        }

        const { data: progressData, error: progressError } = await supabase
          .from("watch_progress")
          .select("video_id, watched_seconds, updated_at")
          .eq("user_id", currentUser.id)
          .gt("watched_seconds", 0)
          .order("updated_at", { ascending: false });

        if (progressError) {
          console.error("視聴履歴の取得に失敗しました:", progressError);
        } else {
          setProgress((progressData || []) as Progress[]);
        }
      }

      setLoading(false);
    };

    loadVideos();
  }, []);

  const genres = useMemo(() => {
    const values = videos
      .map((video) => video.genre)
      .filter((genre): genre is string => Boolean(genre));

    return ["すべて", ...Array.from(new Set(values))];
  }, [videos]);

  const filteredVideos = useMemo(() => {
    return videos.filter((video) => {
      const matchesSearch =
        video.title.toLowerCase().includes(search.toLowerCase()) ||
        (video.description || "").toLowerCase().includes(search.toLowerCase());

      const matchesGenre =
        selectedGenre === "すべて" || video.genre === selectedGenre;

      return matchesSearch && matchesGenre;
    });
  }, [videos, search, selectedGenre]);

  const myListVideos = videos.filter((video) => myList.includes(video.id));

  const continueVideos = progress
    .map((item) => {
      const video = videos.find((v) => v.id === item.video_id);
      return video ? { video, watchedSeconds: item.watched_seconds } : null;
    })
    .filter(
      (item): item is { video: Video; watchedSeconds: number } =>
        item !== null
    );

  const openVideo = (id: string) => {
    window.location.href = `/watch/${id}`;
  };

  function formatReleaseDate(date: string | null) {
    if (!date) return "配信日未定";
    const parts = date.split("-");
    return `${Number(parts[1])}月${Number(parts[2])}日配信開始`;
  }

  function formatDuration(seconds: number | null) {
    if (seconds === null || seconds <= 0) return "";

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    if (hours > 0) {
      return minutes > 0 ? `${hours}時間${minutes}分` : `${hours}時間`;
    }

    if (minutes > 0) return `${minutes}分`;
    return `${remainingSeconds}秒`;
  }

  function formatTime(seconds: number) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) return `${hours}時間${minutes}分`;
    return `${minutes}分`;
  }

  function getGenreAndDuration(video: Video) {
    const parts = [];
    if (video.genre) parts.push(video.genre);

    const duration = formatDuration(video.duration_seconds);
    if (duration) parts.push(duration);

    return parts.join(" ｜ ");
  }

  async function toggleMyList(videoId: string) {
    if (!userId) {
      alert("マイリストを利用するにはログインしてください。");
      return;
    }

    if (myList.includes(videoId)) {
      const { error } = await supabase
        .from("my_list")
        .delete()
        .eq("user_id", userId)
        .eq("video_id", videoId);

      if (error) {
        alert("マイリストから削除できませんでした。");
        console.error(error);
        return;
      }

      setMyList((current) => current.filter((id) => id !== videoId));
    } else {
      const { error } = await supabase.from("my_list").insert({
        user_id: userId,
        video_id: videoId,
      });

      if (error) {
        alert("マイリストに追加できませんでした。");
        console.error(error);
        return;
      }

      setMyList((current) => [...current, videoId]);
    }
  }

  const horizontalRow: React.CSSProperties = {
    display: "flex",
    gap: 18,
    overflowX: "auto",
    overflowY: "hidden",
    paddingBottom: 16,
    scrollSnapType: "x mandatory",
    WebkitOverflowScrolling: "touch",
    scrollbarWidth: "thin",
    scrollbarColor: "#78633c #171717",
  };

  const horizontalCard: React.CSSProperties = {
    flex: "0 0 175px",
    minWidth: 0,
    scrollSnapAlign: "start",
  };

  function renderVideoCard(video: Video) {
    return (
      <div key={video.id} style={horizontalCard}>
        <div onClick={() => openVideo(video.id)} style={{ cursor: "pointer" }}>
          <div style={{
            aspectRatio: "2 / 3",
            background: "#1b1b1b",
            borderRadius: 5,
            overflow: "hidden",
            border: "1px solid #292929",
          }}>
            {video.poster_url ? (
              <img
                src={video.poster_url}
                alt={video.title}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            ) : (
              <div style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: gold,
                fontSize: 17,
                padding: 12,
                textAlign: "center",
              }}>
                {video.title}
              </div>
            )}
          </div>

          <h3 style={{
            fontSize: 15,
            margin: "12px 0 6px",
            fontWeight: 700,
          }}>
            {video.title}
          </h3>
        </div>

        {getGenreAndDuration(video) && (
          <p style={{
            color: gold,
            fontSize: 12,
            margin: "0 0 8px",
          }}>
            {getGenreAndDuration(video)}
          </p>
        )}

        {video.director && (
          <p style={{
            color: "#cccccc",
            fontSize: 12,
            margin: "0 0 8px",
          }}>
            監督：{video.director}
          </p>
        )}

        {video.description && (
          <p style={{
            color: "#aaaaaa",
            fontSize: 12,
            lineHeight: 1.7,
            margin: "0 0 12px",
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
          }}>
            {video.description}
          </p>
        )}

        <button
          onClick={() => toggleMyList(video.id)}
          style={{
            width: "100%",
            padding: "9px 5px",
            background: myList.includes(video.id) ? "#302719" : "#171717",
            color: myList.includes(video.id) ? gold : "#cccccc",
            border: `1px solid ${myList.includes(video.id) ? gold : "#444444"}`,
            borderRadius: 3,
            cursor: "pointer",
            fontSize: 12,
          }}
        >
          {myList.includes(video.id)
            ? "✓ マイリスト登録済み"
            : "＋ マイリストに追加"}
        </button>
      </div>
    );
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: "#080808",
      color: "#ffffff",
      fontFamily: "Arial, sans-serif",
    }}>
      {showIntro && (
        <>
          <style>{`
            @keyframes introLogoReveal {
              0% { opacity: 0; transform: translateY(8px) scale(.985); filter: blur(12px); }
              100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
            }
            @keyframes introScreenOut { to { opacity: 0; visibility: hidden; } }
            @keyframes introLightSweep {
              0% { stroke-dashoffset: 1000; opacity: 0; }
              12% { opacity: .95; }
              78% { opacity: .9; }
              100% { stroke-dashoffset: 0; opacity: 0; }
            }
            .intro-screen {
              position: fixed; inset: 0; z-index: 9999; display: flex;
              align-items: center; justify-content: center; overflow: hidden;
              background: #000000;
            }
            .intro-screen.intro-leave { animation: introScreenOut .6s ease forwards; }
            .intro-logo {
              position: relative; display: inline-block; opacity: 0;
              animation: introLogoReveal 2s cubic-bezier(.2,.7,.2,1) .65s both;
            }
            .intro-wordmark {
              position: relative; z-index: 2;
              font-family: Arial, Helvetica, sans-serif;
              font-size: clamp(39px, 9vw, 76px); font-weight: 800;
              letter-spacing: -3px; white-space: nowrap;
              text-shadow: 0 0 24px rgba(255,255,255,.08);
            }
            .intro-orbit {
              position: absolute; inset: 0; width: 100vw; height: 100vh;
              left: 50%; top: 50%; transform: translate(-50%,-50%);
              overflow: visible; pointer-events: none; z-index: 3;
            }
            .intro-arrow-halo, .intro-arrow-line {
              fill: none; stroke: #168cff; stroke-linecap: round; stroke-linejoin: round;
            }
            .intro-arrow-halo { stroke-width: 13; opacity: .18; filter: drop-shadow(0 0 9px rgba(22,140,255,.5)); }
            .intro-arrow-line { stroke-width: 6; }
            .intro-arrow-head { fill: #168cff; stroke: #168cff; stroke-linejoin: round; stroke-width: 2; }
            .intro-arrow-shine {
              fill: none; stroke: #ffffff; stroke-width: 3; stroke-linecap: round;
              stroke-dasharray: 55 945; stroke-dashoffset: 1000; opacity: 0;
              filter: drop-shadow(0 0 5px #8fd4ff) drop-shadow(0 0 12px #168cff);
              animation: introLightSweep .85s ease-in-out 3.05s 1 both;
            }
            @media (prefers-reduced-motion: reduce) {
              .intro-logo { animation-duration: .01ms; animation-delay: 0ms; }
              .intro-arrow-shine { animation: none; opacity: 0; }
            }
          `}</style>
          <div className={`intro-screen${introLeaving ? " intro-leave" : ""}`} aria-label="hamazon prime 起動画面">
            <div style={{ width: "100%", padding: "24px", textAlign: "center" }}>
              <div className="intro-logo">
                <div className="intro-wordmark">
                  <span style={{ color: "#ffffff" }}>hamazon</span>
                  <span style={{ color: "#00A8E0", marginLeft: 6, textShadow: "0 0 22px rgba(0,168,224,.28)" }}>prime</span>
                </div>
                <svg className="intro-orbit" viewBox="0 0 1000 600" preserveAspectRatio="none" role="presentation" aria-hidden="true">
                  <path className="intro-arrow-halo" d="M 365 350 C 445 405, 555 405, 635 350" />
                  <path className="intro-arrow-line" d="M 365 350 C 445 405, 555 405, 635 350" />
                  <path className="intro-arrow-head" d="M 619 354 C 635 341 650 332 665 330 C 662 346 657 360 648 373 C 650 357 641 350 619 354 Z" />
                  <path className="intro-arrow-shine" pathLength="1000" d="M 365 350 C 445 405, 555 405, 635 350" />
                </svg>
              </div>
            </div>
          </div>
        </>
      )}
      <header style={{
        height: 76,
        padding: "0 5%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "#080808",
        borderBottom: "1px solid #242424",
        position: "relative",
        zIndex: 2,
      }}>
        <div style={{
          fontSize: 27,
          fontWeight: 800,
          letterSpacing: "-1px",
        }}>
          <span style={{ color: "#ffffff" }}>hamazon</span>
          <span style={{ color: gold }}> prime</span>
        </div>

        <nav style={{ display: "flex", gap: 24, alignItems: "center" }}>
          <a href="/" style={{ color: gold, textDecoration: "none", fontSize: 14 }}>
            ホーム
          </a>
          <a href="/admin" style={{ color: "#aaaaaa", textDecoration: "none", fontSize: 14 }}>
            管理画面
          </a>
        </nav>
      </header>

      {featured ? (
        <section style={{
          minHeight: 490,
          position: "relative",
          display: "flex",
          alignItems: "center",
          padding: "65px 7%",
          backgroundImage: featured.hero_url
            ? `linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.72) 43%, rgba(0,0,0,0.12) 100%), url("${featured.hero_url}")`
            : "linear-gradient(120deg, #242018, #080808 65%)",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}>
          <div style={{ maxWidth: 590, position: "relative", zIndex: 1 }}>
            <div style={{
              color: gold,
              fontSize: 13,
              letterSpacing: 4,
              marginBottom: 18,
              fontWeight: 700,
            }}>
              hamazon prime ORIGINAL
            </div>

            <h1 style={{
              fontSize: "clamp(32px, 5vw, 58px)",
              lineHeight: 1.2,
              margin: "0 0 20px",
              fontWeight: 800,
            }}>
              {featured.title}
            </h1>

            {getGenreAndDuration(featured) && (
              <div style={{ color: gold, marginBottom: 16, fontSize: 14 }}>
                {getGenreAndDuration(featured)}
              </div>
            )}

            {featured.director && (
              <p style={{
                color: "#cccccc",
                fontSize: 14,
                margin: "0 0 14px",
              }}>
                監督：{featured.director}
              </p>
            )}

            <p style={{
              color: "#dddddd",
              fontSize: 15,
              lineHeight: 1.9,
              marginBottom: 28,
              whiteSpace: "pre-wrap",
            }}>
              {featured.description || "この作品をお楽しみください。"}
            </p>

            {featured.published ? (
              <button
                onClick={() => openVideo(featured.id)}
                style={{
                  background: gold,
                  color: "#080808",
                  border: "none",
                  padding: "14px 32px",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                  borderRadius: 3,
                }}
              >
                ▶ 視聴する
              </button>
            ) : (
              <div style={{
                display: "inline-block",
                background: "rgba(0,0,0,0.65)",
                border: `1px solid ${gold}`,
                color: gold,
                padding: "13px 24px",
                fontSize: 16,
                fontWeight: 700,
                letterSpacing: 1,
                borderRadius: 3,
              }}>
                {formatReleaseDate(featured.release_date)}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section style={{
          minHeight: 330,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "55px 7%",
          background: "linear-gradient(120deg, #242018, #080808 70%)",
        }}>
          <div style={{
            color: gold,
            fontSize: 13,
            letterSpacing: 4,
            marginBottom: 18,
          }}>
            WELCOME TO
          </div>
          <h1 style={{ fontSize: 46, margin: "0 0 16px" }}>
            hamazon <span style={{ color: gold }}>prime</span>
          </h1>
          <p style={{ color: "#bbbbbb", fontSize: 15 }}>
            ここでしか出会えない映像体験を。
          </p>
        </section>
      )}

      {loading ? (
        <section style={{ padding: "40px 5%", color: "#aaaaaa" }}>
          読み込んでいます...
        </section>
      ) : (
        <>
          {continueVideos.length > 0 && (
            <section style={{ padding: "38px 5% 10px" }}>
              <h2 style={{ fontSize: 23, margin: "0 0 22px" }}>
                視聴途中の作品
              </h2>

              <div style={horizontalRow}>
                {continueVideos.map(({ video, watchedSeconds }) => (
                  <div key={video.id} style={horizontalCard}>
                    <div onClick={() => openVideo(video.id)} style={{ cursor: "pointer" }}>
                      <div style={{
                        aspectRatio: "2 / 3",
                        background: "#1b1b1b",
                        borderRadius: 5,
                        overflow: "hidden",
                        position: "relative",
                      }}>
                        {video.poster_url && (
                          <img
                            src={video.poster_url}
                            alt={video.title}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        )}
                        <div style={{
                          position: "absolute",
                          bottom: 0,
                          left: 0,
                          right: 0,
                          height: 5,
                          background: "#555555",
                        }}>
                          <div style={{
                            height: "100%",
                            width: video.duration_seconds
                              ? `${Math.min(100, (watchedSeconds / video.duration_seconds) * 100)}%`
                              : "0%",
                            background: gold,
                          }} />
                        </div>
                      </div>
                      <h3 style={{ fontSize: 15, margin: "12px 0 5px" }}>
                        {video.title}
                      </h3>
                      {video.director && (
                        <p style={{ color: "#cccccc", fontSize: 12, margin: "0 0 5px" }}>
                          監督：{video.director}
                        </p>
                      )}
                      <p style={{ color: "#aaaaaa", fontSize: 12, margin: 0 }}>
                        {formatTime(watchedSeconds)}まで視聴
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {myListVideos.length > 0 && (
            <section style={{ padding: "38px 5% 10px" }}>
              <h2 style={{ fontSize: 23, margin: "0 0 22px" }}>
                マイリスト
              </h2>

              <div style={horizontalRow}>
                {myListVideos.map((video) => renderVideoCard(video))}
              </div>
            </section>
          )}
        </>
      )}

      <section style={{ padding: "45px 5% 70px" }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 18,
          marginBottom: 28,
        }}>
          <div>
            <h2 style={{ fontSize: 25, margin: "0 0 8px" }}>
              作品を探す
            </h2>
            <p style={{ color: "#888888", fontSize: 13, margin: 0 }}>
              あなたのお気に入りの作品を見つけましょう。
            </p>
          </div>

          <input
            type="text"
            placeholder="作品名・キーワードで検索"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: "min(100%, 300px)",
              padding: "12px 15px",
              background: "#171717",
              border: "1px solid #444444",
              color: "#ffffff",
              borderRadius: 4,
              fontSize: 14,
            }}
          />
        </div>

        <div style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 32,
        }}>
          {genres.map((genre) => (
            <button
              key={genre}
              onClick={() => setSelectedGenre(genre)}
              style={{
                padding: "8px 18px",
                borderRadius: 20,
                border: selectedGenre === genre ? `1px solid ${gold}` : "1px solid #444444",
                background: selectedGenre === genre ? gold : "#151515",
                color: selectedGenre === genre ? "#080808" : "#cccccc",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              {genre}
            </button>
          ))}
        </div>

        {filteredVideos.length === 0 ? (
          <p style={{ color: "#aaaaaa", padding: "30px 0" }}>
            公開中の作品はまだありません。
          </p>
        ) : (
          <div style={horizontalRow}>
            {filteredVideos.map((video) => renderVideoCard(video))}
          </div>
        )}
      </section>

      <footer style={{
        borderTop: "1px solid #292929",
        padding: "28px 5%",
        color: "#777777",
        fontSize: 12,
        textAlign: "center",
      }}>
        © hamazon prime
      </footer>
    </main>
  );
}
