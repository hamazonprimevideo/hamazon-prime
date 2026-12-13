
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
            @keyframes introWordReveal {
              0% { opacity: 0; transform: translateY(10px) scale(.985); filter: blur(14px); }
              55% { opacity: .42; filter: blur(6px); }
              100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
            }
            @keyframes introStrokeDraw {
              0% { stroke-dashoffset: 1000; opacity: 0; }
              4% { opacity: 1; }
              100% { stroke-dashoffset: 0; opacity: 1; }
            }
            @keyframes introArrowHeadReveal {
              0%, 82% { opacity: 0; transform: scale(.25) rotate(-20deg); }
              100% { opacity: 1; transform: scale(1) rotate(0); }
            }
            @keyframes introCometFlash {
              0% { opacity: 0; transform: scale(.25); }
              12% { opacity: 1; transform: scale(1.2); }
              72% { opacity: 1; transform: scale(1); }
              100% { opacity: 0; transform: scale(.55); }
            }
            @keyframes introSparkPulse {
              0%, 100% { opacity: 0; transform: scale(.25) rotate(0deg); }
              35% { opacity: 1; transform: scale(1.6) rotate(45deg); }
              65% { opacity: .75; transform: scale(.9) rotate(90deg); }
            }
            @keyframes introArrowGlow {
              0%, 100% { filter: drop-shadow(0 0 5px rgba(0,145,255,.55)) drop-shadow(0 0 12px rgba(0,110,255,.3)); }
              50% { filter: drop-shadow(0 0 12px rgba(105,195,255,.95)) drop-shadow(0 0 30px rgba(0,125,255,.75)); }
            }
            @keyframes introStarOrbit {
              0% { opacity: 0; transform: translateY(8px) scale(.35) rotate(0deg); }
              18% { opacity: 1; }
              78% { opacity: .9; }
              100% { opacity: 0; transform: translateY(-8px) scale(1.1) rotate(100deg); }
            }
            .intro-trailing-star { fill: #eaf7ff; opacity: 0; filter: url(#introStarGlow); animation: introStarOrbit .85s ease-out 3.05s both; }
            .intro-trailing-star.t2 { animation-delay: 3.16s; }
            .intro-trailing-star.t3 { animation-delay: 3.28s; }
            .intro-trailing-star.t4 { animation-delay: 3.4s; }
            .intro-trailing-star.t5 { animation-delay: 3.52s; }
            @keyframes introScreenOut { to { opacity: 0; visibility: hidden; } }
            .intro-screen {
              position: fixed; inset: 0; z-index: 9999; display: flex;
              align-items: center; justify-content: center; overflow: hidden;
              background: #000000;
            }
            .intro-screen.intro-leave { animation: introScreenOut .6s ease forwards; }
            .intro-wordmark {
              position: relative; z-index: 2; opacity: 0;
              animation: introWordReveal 1.8s cubic-bezier(.2,.7,.2,1) .8s both;
              font-family: Arial, Helvetica, sans-serif;
              font-size: clamp(39px, 9vw, 76px); font-weight: 800;
              letter-spacing: -3px; white-space: nowrap;
              text-shadow: 0 0 24px rgba(255,255,255,.08);
            }
            .intro-logo { position: relative; display: inline-block; }
            .intro-orbit {
              position: absolute; inset: 0; width: 100vw; height: 100vh;
              left: 50%; top: 50%; transform: translate(-50%,-50%);
              overflow: visible; pointer-events: none; z-index: 3;
            }
            .intro-arrow-halo, .intro-arrow-line {
              fill: none; stroke-linecap: round; stroke-dasharray: 1000; stroke-dashoffset: 1000;
              opacity: 0; animation: introStrokeDraw .72s cubic-bezier(.15,.8,.2,1) 2.95s both, introArrowGlow 1.1s ease-in-out 3.7s infinite;
            }
            .intro-arrow-halo { stroke: #168cff; stroke-width: 15; filter: url(#introStarGlow); }
            .intro-arrow-line { stroke: #168cff; stroke-width: 7; filter: url(#introStarGlow); }
            .intro-arrow-head {
              opacity: 0; fill: #168cff; filter: url(#introStarGlow);
              transform-box: fill-box; transform-origin: center;
              animation: introArrowHeadReveal .22s cubic-bezier(.2,.8,.2,1) 3.48s both, introArrowGlow 1.1s ease-in-out 3.7s infinite;
            }
            .intro-comet-star { opacity: 0; filter: url(#introStarGlow); animation: introCometFlash .72s ease-out 2.92s both; }
            .intro-spark { fill: #fff8dc; opacity: 0; filter: url(#introStarGlow); animation: introSparkPulse .7s ease-in-out 3.05s 2; }
            .intro-spark.s2 { animation-delay: 3.22s; }
            .intro-spark.s3 { animation-delay: 3.38s; }
            @media (prefers-reduced-motion: reduce) {
              .intro-wordmark, .intro-arrow-halo, .intro-arrow-line, .intro-arrow-head, .intro-comet-star, .intro-spark, .intro-trailing-star { animation-duration: .01ms; animation-delay: 0ms; }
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
                  <defs>
                    <linearGradient id="introBlue" x1="0%" y1="100%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#0874d8" />
                      <stop offset="55%" stopColor="#168cff" />
                      <stop offset="100%" stopColor="#63c4ff" />
                    </linearGradient>
                    <filter id="introStarGlow" x="-120%" y="-120%" width="340%" height="340%">
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feGaussianBlur stdDeviation="11" in="SourceGraphic" result="wide" />
                      <feMerge><feMergeNode in="wide" /><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                    </filter>
                    <radialGradient id="introCometCore">
                      <stop offset="0%" stopColor="#ffffff" />
                      <stop offset="35%" stopColor="#fff7d8" />
                      <stop offset="100%" stopColor="#f2b943" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <path className="intro-arrow-halo" pathLength="1000" d="M 365 350 C 445 405, 555 405, 635 350" />
                  <path className="intro-arrow-line" pathLength="1000" d="M 365 350 C 445 405, 555 405, 635 350" />
                  <path className="intro-arrow-head" d="M 619 354 C 635 341 650 332 665 330 C 662 346 657 360 648 373 C 650 357 641 350 619 354 Z" />
                  <g className="intro-comet-star">
                    <circle r="29" fill="url(#introCometCore)" />
                    <path d="M 0 -20 L 3 -4 L 19 0 L 3 4 L 0 20 L -3 4 L -19 0 L -3 -4 Z" fill="#fff9e8" />
                    <circle r="5" fill="#ffffff" />
                    <animateMotion dur=".72s" begin="2.92s" fill="freeze" path="M 970 35 C 900 55, 850 115, 790 175 C 735 230, 700 270, 650 300 C 560 352, 450 405, 365 350 C 445 405, 555 405, 635 350" />
                  </g>
                  <path className="intro-spark" d="M 0 -10 L 2 -2 L 10 0 L 2 2 L 0 10 L -2 2 L -10 0 L -2 -2 Z" transform="translate(810 155)" />
                  <path className="intro-spark s2" d="M 0 -9 L 2 -2 L 9 0 L 2 2 L 0 9 L -2 2 L -9 0 L -2 -2 Z" transform="translate(710 265)" />
                  <path className="intro-spark s3" d="M 0 -8 L 2 -2 L 8 0 L 2 2 L 0 8 L -2 2 L -8 0 L -2 -2 Z" transform="translate(565 390)" />
                  <g aria-hidden="true">
                    <path className="intro-trailing-star" d="M 0 -6 L 1.5 -1.5 L 6 0 L 1.5 1.5 L 0 6 L -1.5 1.5 L -6 0 L -1.5 -1.5 Z" transform="translate(390 365)" />
                    <path className="intro-trailing-star t2" d="M 0 -5 L 1 -1 L 5 0 L 1 1 L 0 5 L -1 1 L -5 0 L -1 -1 Z" transform="translate(455 391)" />
                    <path className="intro-trailing-star t3" d="M 0 -7 L 1.5 -1.5 L 7 0 L 1.5 1.5 L 0 7 L -1.5 1.5 L -7 0 L -1.5 -1.5 Z" transform="translate(525 394)" />
                    <path className="intro-trailing-star t4" d="M 0 -5 L 1 -1 L 5 0 L 1 1 L 0 5 L -1 1 L -5 0 L -1 -1 Z" transform="translate(585 375)" />
                    <circle className="intro-trailing-star t5" r="3" cx="620" cy="355" />
                  </g>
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
