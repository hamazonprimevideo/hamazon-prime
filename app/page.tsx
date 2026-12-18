"use client";

import { useEffect, useMemo, useState, type TouchEvent } from "react";
import { supabase } from "@/lib/supabase";

type Video = {
  id: string;
  title: string;
  description: string | null;
  genre: string | null;
  content_type: string | null;
  director: string | null;
  poster_url: string | null;
  video_url: string | null;
  trailer_url: string | null;
  hero_url: string | null;
  published: boolean;
  is_featured: boolean;
  release_date: string | null;
  release_year: number | null;
  duration_seconds: number | null;
  created_at?: string;
};

type Progress = {
  video_id: string;
  watched_seconds: number;
  updated_at: string;
};

type ReviewRating = {
  video_id: string;
  rating: number;
};

type ReviewStat = {
  average: number;
  count: number;
};

async function playOpeningSound(fromUserGesture = false): Promise<boolean> {
  const browserWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
  const AudioContextClass = window.AudioContext || browserWindow.webkitAudioContext;
  if (!AudioContextClass) return false;

  const audio = new AudioContextClass();
  try {
    if (audio.state !== "running" && !fromUserGesture) {
      await audio.close();
      return false;
    }
    if (audio.state !== "running") await audio.resume();
    if (audio.state !== "running") {
      await audio.close();
      return false;
    }
  } catch {
    await audio.close().catch(() => {});
    return false;
  }

  const master = audio.createGain();
  master.gain.setValueAtTime(0.82, audio.currentTime);
  master.connect(audio.destination);
  const now = audio.currentTime;

  const impact = (at: number, frequency: number, duration: number, volume: number) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, frequency * 0.48), at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.04);
  };

  const sweep = (at: number, duration: number, startHz: number, endHz: number, volume: number) => {
    const length = Math.ceil(audio.sampleRate * duration);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const fadeIn = Math.min(1, i / (audio.sampleRate * 0.12));
      const fadeOut = Math.pow(1 - i / length, 1.7);
      data[i] = (Math.random() * 2 - 1) * fadeIn * fadeOut;
    }
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(startHz, at);
    filter.frequency.exponentialRampToValueAtTime(endHz, at + duration);
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(at);
  };

  // 黒画面から光が昇るまで、低く静かな緊張感を作る
  impact(now + 0.12, 42, 2.2, 0.16);
  // 2.45秒：光の玉が昇り始める、低音のうねりと上昇する風音
  impact(now + 2.45, 58, 1.65, 0.72);
  sweep(now + 2.48, 2.35, 90, 2200, 0.19);
  // 4.85秒：ロゴ出現。重厚なシネマティック・インパクト
  impact(now + 4.85, 76, 1.8, 0.9);
  impact(now + 4.9, 152, 0.85, 0.2);
  // 5.35秒：矢印のアーチが描かれる、金属的なきらめき
  sweep(now + 5.38, 1.35, 700, 5200, 0.12);
  // 6.85秒：矢印の先端が描かれる瞬間
  impact(now + 6.86, 110, 0.72, 0.34);
  sweep(now + 6.88, 0.48, 1800, 6500, 0.1);
  // 7.75秒：余韻を残す低音
  impact(now + 7.72, 52, 1.15, 0.42);

  window.setTimeout(() => {
    void audio.close().catch(() => {});
  }, 11000);
  return true;
}

export default function Home() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [upcomingVideos, setUpcomingVideos] = useState<Video[]>([]);
  const [featuredVideos, setFeaturedVideos] = useState<Video[]>([]);
  const [activeFeaturedIndex, setActiveFeaturedIndex] = useState(0);
  const [previousFeatured, setPreviousFeatured] = useState<Video | null>(null);
  const [myList, setMyList] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedSort, setSelectedSort] = useState("newest");
  const [selectedGenre, setSelectedGenre] = useState("すべて");
  const [selectedAvailability, setSelectedAvailability] = useState<"published" | "upcoming" | "mylist" | "ranking">("published");
  const [loading, setLoading] = useState(true);
  const [reviewStats, setReviewStats] = useState<Record<string, ReviewStat>>({});
  const [weeklyRanking, setWeeklyRanking] = useState<{ video: Video; views: number }[]>([]);
  const [removingProgressId, setRemovingProgressId] = useState<string | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [showLaunchSplashText, setShowLaunchSplashText] = useState(true);
  const [showAudioPrompt, setShowAudioPrompt] = useState(false);

  useEffect(() => {
    // アプリを開くたびにオープニングと同期したサウンドを再生する
    const timer = window.setTimeout(() => setShowLaunchSplash(false), 8600);
    void playOpeningSound().then((started) => {
      setShowAudioPrompt(!started);
    });
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  const gold = "#D6AD55";
  const featured = featuredVideos[activeFeaturedIndex] ?? null;
  const featuredCreatedAt = featured && featured.created_at ? new Date(featured.created_at).getTime() : 0;
  const featuredIsNew = featuredCreatedAt > 0 && Date.now() >= featuredCreatedAt && Date.now() - featuredCreatedAt <= 48 * 60 * 60 * 1000;

  useEffect(() => {
    const loadVideos = async () => {
      const { data: userData } = await supabase.auth.getUser();
      const currentUser = userData.user;

      if (currentUser) setUserId(currentUser.id);

      const { data: videoData, error: videoError } = await supabase
        .from("videos")
        .select("*")
        .order("created_at", { ascending: false });

      if (videoError) {
        console.error("作品の取得に失敗しました:", videoError);
        setLoading(false);
        return;
      }

      const allVideos = (videoData || []) as Video[];
      const publishedItems = allVideos.filter((video) => video.published);
      setVideos(publishedItems);

      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - 7);
      const { data: weeklyEvents, error: weeklyEventsError } = await supabase
        .from("watch_events")
        .select("video_id")
        .gte("created_at", weekStart.toISOString());
      if (weeklyEventsError) {
        console.error("週間ランキングの取得に失敗しました:", weeklyEventsError);
      } else {
        const counts = new Map<string, number>();
        (weeklyEvents || []).forEach((event) => {
          counts.set(event.video_id, (counts.get(event.video_id) || 0) + 1);
        });
        setWeeklyRanking(publishedItems.map((video) => ({ video, views: counts.get(video.id) || 0 })).filter((item) => item.views > 0).sort((a, b) => b.views - a.views).slice(0, 10));
      }
      setUpcomingVideos(allVideos.filter((video) => !video.published));
      const featuredItems = allVideos.filter((video) => video.is_featured);
      setFeaturedVideos(featuredItems);
      setActiveFeaturedIndex(0);

      const videoIds = allVideos.map((video) => video.id);

      if (videoIds.length > 0) {
        const { data: reviewData, error: reviewError } = await supabase
          .from("video_reviews")
          .select("video_id, rating")
          .in("video_id", videoIds);

        if (reviewError) {
          console.error("レビュー評価の取得に失敗しました:", reviewError);
        } else {
          const grouped: Record<string, { total: number; count: number }> = {};

          ((reviewData || []) as ReviewRating[]).forEach((review) => {
            if (!grouped[review.video_id]) {
              grouped[review.video_id] = { total: 0, count: 0 };
            }
            grouped[review.video_id].total += review.rating;
            grouped[review.video_id].count += 1;
          });

          const stats: Record<string, ReviewStat> = {};
          Object.entries(grouped).forEach(([videoId, value]) => {
            stats[videoId] = {
              average: value.total / value.count,
              count: value.count,
            };
          });
          setReviewStats(stats);
        }
      }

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

  useEffect(() => {
    if (activeFeaturedIndex >= featuredVideos.length) {
      setActiveFeaturedIndex(Math.max(0, featuredVideos.length - 1));
    }
  }, [featuredVideos.length, activeFeaturedIndex]);

  const filteredVideos = useMemo(() => {
    return videos.filter((video) => {
      const matchesSearch =
        video.title.toLowerCase().includes(search.toLowerCase()) ||
        (video.description || "").toLowerCase().includes(search.toLowerCase());

      const matchesGenre = selectedGenre === "すべて" || video.genre === selectedGenre;
      return matchesSearch && matchesGenre;
    });
  }, [videos, search, selectedGenre]);

  const sortedFilteredVideos = useMemo(() => {
    const sorted = [...filteredVideos];

    sorted.sort((a, b) => {
      if (selectedSort === "rating") {
        const ratingA = reviewStats[a.id];
        const ratingB = reviewStats[b.id];
        if (!ratingA && !ratingB) return 0;
        if (!ratingA) return 1;
        if (!ratingB) return -1;
        return ratingB.average - ratingA.average || ratingB.count - ratingA.count;
      }

      if (selectedSort === "yearDesc" || selectedSort === "yearAsc") {
        const yearA = a.release_year;
        const yearB = b.release_year;
        if (!yearA && !yearB) return 0;
        if (!yearA) return 1;
        if (!yearB) return -1;
        return selectedSort === "yearDesc" ? yearB - yearA : yearA - yearB;
      }

      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    return sorted;
  }, [filteredVideos, reviewStats, selectedSort]);

  const filteredUpcomingVideos = useMemo(() => {
    return upcomingVideos.filter((video) => {
      const matchesSearch =
        video.title.toLowerCase().includes(search.toLowerCase()) ||
        (video.description || "").toLowerCase().includes(search.toLowerCase());
      const matchesGenre = selectedGenre === "すべて" || video.genre === selectedGenre;
      return matchesSearch && matchesGenre;
    });
  }, [upcomingVideos, search, selectedGenre]);

  const genreOptions = useMemo(() => {
    const values = [...videos, ...upcomingVideos].map((video) => video.genre?.trim()).filter((genre): genre is string => Boolean(genre));
    return ["すべて", ...Array.from(new Set(values))];
  }, [videos, upcomingVideos]);

  const publishedGenreGroups = useMemo(() => {
    const groups = new Map<string, Video[]>();
    sortedFilteredVideos.forEach((video) => {
      const type = video.content_type?.trim() || "その他";
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type)!.push(video);
    });
    return Array.from(groups.entries());
  }, [sortedFilteredVideos]);

  const upcomingGenreGroups = useMemo(() => {
    const groups = new Map<string, Video[]>();
    filteredUpcomingVideos.forEach((video) => {
      const type = video.content_type?.trim() || "その他";
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type)!.push(video);
    });
    return Array.from(groups.entries());
  }, [filteredUpcomingVideos]);

  const myListVideos = videos.filter((video) => myList.includes(video.id));

  const filteredMyListVideos = myListVideos.filter((video) => {
    const matchesSearch = video.title.toLowerCase().includes(search.toLowerCase()) || (video.description || "").toLowerCase().includes(search.toLowerCase());
    const matchesGenre = selectedGenre === "すべて" || video.genre === selectedGenre;
    return matchesSearch && matchesGenre;
  });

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

  function showPreviousFeatured() {
    if (featuredVideos.length < 2) return;
    setPreviousFeatured(featured);
    setActiveFeaturedIndex((current) =>
      current === 0 ? featuredVideos.length - 1 : current - 1
    );
  }

  function showNextFeatured() {
    if (featuredVideos.length < 2) return;
    setPreviousFeatured(featured);
    setActiveFeaturedIndex((current) =>
      current === featuredVideos.length - 1 ? 0 : current + 1
    );
  }

  function selectFeatured(index: number) {
    if (index === activeFeaturedIndex) return;
    setPreviousFeatured(featured);
    setActiveFeaturedIndex(index);
  }

  useEffect(() => {
    if (!previousFeatured) return;
    const timer = window.setTimeout(() => setPreviousFeatured(null), 1100);
    return () => window.clearTimeout(timer);
  }, [activeFeaturedIndex, previousFeatured]);

  function handleHeroTouchStart(event: TouchEvent<HTMLElement>) {
    setTouchStartX(event.changedTouches[0]?.clientX ?? null);
  }

  function handleHeroTouchEnd(event: TouchEvent<HTMLElement>) {
    if (touchStartX === null) return;
    const endX = event.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;

    const distance = endX - touchStartX;
    if (Math.abs(distance) >= 45) {
      if (distance > 0) showPreviousFeatured();
      else showNextFeatured();
    }
    setTouchStartX(null);
  }

  async function removeContinueWatching(videoId: string) {
    if (!userId || removingProgressId) return;

    const confirmed = window.confirm(
      "この作品を「視聴途中の作品」から削除しますか？\n\n視聴イベントやレビューは削除されません。"
    );

    if (!confirmed) return;

    setRemovingProgressId(videoId);

    const { error } = await supabase
      .from("watch_progress")
      .delete()
      .eq("user_id", userId)
      .eq("video_id", videoId);

    setRemovingProgressId(null);

    if (error) {
      console.error("視聴途中の作品の削除に失敗しました:", error);
      alert(
        "削除できませんでした。\nデータベースの削除権限を確認してください。"
      );
      return;
    }

    setProgress((current) =>
      current.filter((item) => item.video_id !== videoId)
    );
  }

  function formatReleaseDate(date: string | null) {
    if (!date) return "まもなく配信開始";
    const parts = date.split("-");
    return Number(parts[1]) + "月" + Number(parts[2]) + "日配信開始";
  }

  function formatReleaseYear(year: number | null) {
    if (!year) return "";
    return `${year}年`;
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

  function renderReviewStars(videoId: string) {
    const stat = reviewStats[videoId];
    if (!stat || stat.count === 0) return null;

    return (
      <div
        aria-label={`平均評価 ${stat.average.toFixed(1)} 点`}
        title={`平均評価 ${stat.average.toFixed(1)} 点`}
        style={{
          display: "flex",
          color: "#555555",
          fontSize: 16,
          letterSpacing: 2,
          margin: "0 0 8px",
          lineHeight: 1.3,
        }}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = Math.max(0, Math.min(1, stat.average - star + 1)) * 100;
          return (
            <span key={star} style={{
              background: `linear-gradient(90deg, ${gold} ${fill}%, #555555 ${fill}%)`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
            }}>★</span>
          );
        })}
      </div>
    );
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

  const worksGrid: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(145px, 1fr))",
    gap: 24,
    alignItems: "start",
  };

  function renderVideoCard(video: Video) {
    const createdAt = video.created_at ? new Date(video.created_at).getTime() : 0;
    const age = Date.now() - createdAt;
    const isNew = createdAt > 0 && age >= 0 && age <= 48 * 60 * 60 * 1000;

    return (
      <div key={video.id} style={horizontalCard}>
        <div onClick={() => openVideo(video.id)} style={{ cursor: "pointer" }}>
          <div style={{
            aspectRatio: "2 / 3",
            background: "#1b1b1b",
            borderRadius: 5,
            overflow: "hidden",
            border: "1px solid #292929",
            position: "relative",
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
            {isNew && (
              <div style={{
                position: "absolute",
                left: "50%",
                transform: "translateX(-50%)",
                bottom: 10,
                display: "inline-block",
                padding: "6px 14px",
                background: "rgba(0,0,0,0.58)",
                color: "#D6AD55",
                fontSize: 13,
                fontWeight: 800,
                textAlign: "center",
                letterSpacing: 2,
                borderRadius: 9,
                whiteSpace: "nowrap",
              }}>
                新着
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

        {renderReviewStars(video.id)}

        {(video.release_year || video.content_type) && (
          <p style={{ color: "#999999", fontSize: 12, margin: "0 0 8px" }}>
            {video.release_year ? formatReleaseYear(video.release_year) : ""}
            {video.release_year && video.content_type ? " ｜ " : ""}
            {video.content_type || ""}
          </p>
        )}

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

  function renderUpcomingVideoCard(video: Video) {
    return (
      <div key={video.id} style={horizontalCard}>
        <div onClick={() => openVideo(video.id)} style={{ cursor: "pointer" }}>
          <div style={{ aspectRatio: "2 / 3", background: "#1b1b1b", borderRadius: 5, overflow: "hidden", border: "1px solid #292929", position: "relative" }}>
            {video.poster_url ? (
              <img src={video.poster_url} alt={video.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: gold, fontSize: 17, padding: 12, textAlign: "center" }}>{video.title}</div>
            )}
            <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: "8px", display: "inline-block", padding: "6px 12px", background: "rgba(0,0,0,0.58)", color: "#C99532", fontSize: 12, fontWeight: 800, textAlign: "center", letterSpacing: 1, textShadow: "0 1px 2px rgba(0,0,0,0.85)", borderRadius: 9, whiteSpace: "nowrap" }}>
              まもなく配信開始
            </div>
          </div>
          <h3 style={{ fontSize: 15, margin: "12px 0 6px", fontWeight: 700 }}>{video.title}</h3>
        </div>
        <p style={{ color: gold, fontSize: 13, margin: "0 0 8px" }}>{formatReleaseDate(video.release_date)}</p>
        {(video.release_year || video.content_type) && <p style={{ color: "#999999", fontSize: 12, margin: "0 0 8px" }}>{video.release_year ? formatReleaseYear(video.release_year) : ""}{video.release_year && video.content_type ? " ｜ " : ""}{video.content_type || ""}</p>}
        {getGenreAndDuration(video) && <p style={{ color: gold, fontSize: 12, margin: "0 0 8px" }}>{getGenreAndDuration(video)}</p>}
        {video.director && <p style={{ color: "#cccccc", fontSize: 12, margin: "0 0 8px" }}>監督：{video.director}</p>}
        {video.description && <p style={{ color: "#aaaaaa", fontSize: 12, lineHeight: 1.7, margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{video.description}</p>}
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
      <style jsx global>{`

        .launch-splash {
          position: fixed; inset: 0; z-index: 99999; display: flex;
          align-items: center; justify-content: center; overflow: hidden;
          isolation: isolate; background: #000;
          animation: launch-splash-exit .45s cubic-bezier(.4,0,.2,1) 8s forwards;
        }
        .launch-logo {
          position: relative; z-index: 4; padding: 20px 24px;
          font-family: Arial,sans-serif; font-size: clamp(38px,8vw,76px);
          font-weight: 900; letter-spacing: -2.5px; white-space: nowrap;
          opacity: 1; transform: none; isolation: isolate;
        }
        .launch-logo-main { color: #fff; }
        .launch-logo-target {
          display: inline-block; position: relative; z-index: 1;
          color: #fff; opacity: 0; transform: translateY(145px);
          text-shadow: 0 0 0 rgba(255,255,255,0), 0 0 0 rgba(255,224,153,0), 0 0 0 rgba(242,189,85,0);
          animation: launch-o-rise 2.4s cubic-bezier(.2,.72,.22,1) 2.45s forwards,
                     launch-o-glow 2.9s ease-out 2.45s forwards;
          will-change: opacity, transform, text-shadow;
        }
        .launch-logo-target::before {
          content: ""; position: absolute; z-index: -1;
          left: 50%; top: 50%; width: 220vmax; height: 220vmax;
          border-radius: 50%; pointer-events: none;
          background: radial-gradient(circle,
            rgba(255,255,245,.48) 0%,
            rgba(255,246,220,.36) 2%,
            rgba(255,224,153,.25) 12%,
            rgba(242,189,85,.17) 30%,
            rgba(242,189,85,.10) 48%,
            rgba(242,189,85,.04) 66%,
            rgba(242,189,85,0) 82%);
          opacity: 0; transform: translate(-50%,-50%) scale(.015);
          animation: launch-o-light-area 2.4s cubic-bezier(.16,.7,.2,1) 2.45s forwards;
        }
        @keyframes launch-o-rise {
          0% { opacity: 0; transform: translateY(145px); }
          18% { opacity: 0; }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes launch-o-light-area {
          0% { opacity: 0; transform: translate(-50%,-50%) scale(.015); }
          18% { opacity: 1; transform: translate(-50%,-50%) scale(.2); }
          90% { opacity: 1; transform: translate(-50%,-50%) scale(1.38); }
          100% { opacity: 0; transform: translate(-50%,-50%) scale(1.48); }
        }
        .launch-logo-prime { color: #F2BD55; }
        .launch-logo-side {
          opacity: 0;
          animation: launch-logo-side-in .5s ease-out 4.85s forwards;
        }
        @keyframes launch-logo-side-in {
          to { opacity: 1; }
        }
        .launch-logo-arrow {
          position: absolute; left: 7%; bottom: -2px; width: 86%; height: 38px;
          overflow: visible; pointer-events: none;
          transform: none;
        }
        .launch-logo-arrow-line, .launch-logo-arrow-head {
          fill: none; stroke: #F2BD55; stroke-width: 10.5;
          stroke-linecap: round; stroke-linejoin: round;
          filter: drop-shadow(0 0 2px rgba(255,239,194,.72))
                  drop-shadow(0 0 7px rgba(242,189,85,.62))
                  drop-shadow(0 0 16px rgba(242,189,85,.38));
        }
        .launch-logo-arrow-line {
          stroke-dasharray: none; stroke-dashoffset: 0;
          opacity: 0;
          animation: launch-arc-appear .6s ease-out 2s forwards;
        }
        @keyframes launch-arc-appear {
          to { opacity: 1; }
        }
        .launch-logo-arrow-head {
          stroke-dasharray: 90; stroke-dashoffset: 90;
          animation: launch-arrow-draw .9s cubic-bezier(.2,.75,.2,1) 6.85s forwards;
        }
        @keyframes launch-arrow-draw { to { stroke-dashoffset: 0; } }
        @keyframes launch-o-glow {
          0% { text-shadow: 0 0 0 rgba(255,255,255,0), 0 0 0 rgba(255,224,153,0), 0 0 0 rgba(242,189,85,0); }
          22% { text-shadow: 0 0 70px rgba(255,255,255,.76), 0 0 180px rgba(255,224,153,.70), 0 0 340px rgba(242,189,85,.62); }
          90% { text-shadow: 0 0 70px rgba(255,255,255,.76), 0 0 180px rgba(255,224,153,.70), 0 0 340px rgba(242,189,85,.62); }
          100% { text-shadow: 0 0 0 rgba(255,255,255,0), 0 0 0 rgba(255,224,153,0), 0 0 0 rgba(242,189,85,0); }
        }
        @keyframes launch-splash-exit { to { opacity:0; visibility:hidden; pointer-events:none; } }
        /* スプラッシュ演出は端末の動き軽減設定に左右されず、全端末で同じ尺に統一 */

        @keyframes featuredDissolve {
          0% { opacity: 0; filter: blur(4px); }
          18% { opacity: 0.18; filter: blur(3px); }
          100% { opacity: 1; filter: blur(0); }
        }

        @media (max-width: 600px) {
          .launch-logo-arrow {
            left: 22% !important;
            width: 56% !important;
            bottom: 0 !important;
          }

          .featured-hero {
            min-height: 420px !important;
            height: 112vw !important;
            padding: 0 6% 24px !important;
            align-items: flex-end !important;
            background-size: 100% auto !important;
            background-position: top center !important;
            background-repeat: no-repeat !important;
          }

          .featured-hero-image {
            background-size: 100% 100%, 100% auto !important;
            background-position: center, top center !important;
            background-repeat: no-repeat !important;
          }

          .featured-hero-content {
            max-width: 100% !important;
            width: 100% !important;
            padding-top: 0 !important;
          }

          .featured-hero h1 {
            font-size: 32px !important;
            margin-bottom: 12px !important;
          }

          .featured-hero p {
            font-size: 13px !important;
            line-height: 1.7 !important;
          }

          .featured-watch-button {
            padding: 12px 22px !important;
            background: linear-gradient(135deg, #F5D98F 0%, #D6AD55 52%, #B9822D 100%) !important;
            color: #17110A !important;
            border: 1px solid rgba(255,235,180,0.8) !important;
            border-radius: 7px !important;
            font-size: 14px !important;
            font-weight: 800 !important;
            letter-spacing: 0.04em !important;
            box-shadow: 0 4px 16px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.45) !important;
          }

          .featured-watch-button .watch-label-desktop {
            display: none !important;
          }

          .featured-watch-button .watch-label-mobile {
            display: inline !important;
          }
        }
      `}</style>

      {showLaunchSplash && (
        <div className="launch-splash" aria-label="hamazon prime" style={{ position: "fixed", inset: 0, zIndex: 99999, background: "#000", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
          <div className="launch-logo">
            {showLaunchSplashText && (
              <span className="launch-logo-letters"><span className="launch-logo-side"><span className="launch-logo-main">hamaz</span></span><span className="launch-logo-target">o</span><span className="launch-logo-side"><span className="launch-logo-main">n</span><span className="launch-logo-prime"> prime</span></span></span>
            )}
            <svg className="launch-logo-arrow" viewBox="0 0 420 60" aria-hidden="true">
              <path className="launch-logo-arrow-line" d="M 10 7 C 112 7, 292 7, 402 7">
                <animate attributeName="d" begin="5.35s" dur="1.2s" fill="freeze"
                  calcMode="spline" keySplines=".35 0 .2 1"
                  values="M 10 7 C 112 7, 292 7, 402 7;M 10 9 C 130 58, 300 58, 390 10" />
              </path>
              <path className="launch-logo-arrow-head" d="M 355 1 L 390 10 L 370 40" />
            </svg>
          </div>
          {showAudioPrompt && (
            <button
              type="button"
              onClick={() => {
                void playOpeningSound(true).then((started) => setShowAudioPrompt(!started));
              }}
              style={{
                position: "absolute", bottom: "9%", left: "50%", transform: "translateX(-50%)",
                padding: "11px 20px", border: "1px solid rgba(242,189,85,.65)",
                borderRadius: 999, background: "rgba(8,8,8,.82)", color: "#F2BD55",
                fontSize: 13, letterSpacing: ".04em", cursor: "pointer", whiteSpace: "nowrap",
              }}
            >
              ▶ 音を有効にする
            </button>
          )}
        </div>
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
        <section
          className="featured-hero"
          onClick={() => openVideo(featured.id)}
          onTouchStart={handleHeroTouchStart}
          onTouchEnd={handleHeroTouchEnd}
          style={{
            minHeight: 490,
            height: 620,
            boxSizing: "border-box",
            overflow: "hidden",
            position: "relative",
            display: "flex",
            alignItems: "center",
            padding: "65px 7%",
            background: "linear-gradient(120deg, #242018, #080808 65%)",
            touchAction: "pan-y",
          }}
        >
          {previousFeatured?.hero_url && (
            <div className="featured-hero-image" aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: `linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.72) 43%, rgba(0,0,0,0.12) 100%), url("${previousFeatured.hero_url}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat", pointerEvents: "none", zIndex: 0 }} />
          )}
          {featured.hero_url && (
            <div className="featured-hero-image" key={featured.id} aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: `linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.72) 43%, rgba(0,0,0,0.12) 100%), url("${featured.hero_url}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat", animation: previousFeatured ? "featuredDissolve 1050ms cubic-bezier(0.22, 0.61, 0.36, 1) both" : "none", pointerEvents: "none", zIndex: 0 }} />
          )}
          <div className="featured-hero-content" style={{ maxWidth: 590, position: "relative", zIndex: 1 }}>
            <div style={{
              color: gold,
              fontSize: 13,
              letterSpacing: 4,
              marginBottom: 18,
              fontWeight: 700,
            }}>
              hamazon prime ORIGINAL
            </div>

            {featuredIsNew && (
              <div style={{ display: "inline-block", marginBottom: 10, padding: "5px 13px", background: "rgba(0,0,0,0.62)", color: gold, border: "1px solid " + gold, borderRadius: 3, fontSize: 14, fontWeight: 800, letterSpacing: 2 }}>
                新着
              </div>
            )}

            <h1 style={{
              fontSize: "clamp(32px, 5vw, 58px)",
              lineHeight: 1.2,
              margin: "0 0 20px",
              fontWeight: 800,
            }}>
              {featured.title}
            </h1>

            {renderReviewStars(featured.id)}

            {(featured.release_year || featured.content_type) && (
              <div style={{
                color: "#cccccc",
                fontSize: 13,
                marginTop: 8,
                marginBottom: 12,
              }}>
                {featured.release_year ? formatReleaseYear(featured.release_year) : ""}
                {featured.release_year && featured.content_type ? " ｜ " : ""}
                {featured.content_type || ""}
              </div>
            )}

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

            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              {featured.published ? (
                <button
                  onClick={(event) => { event.stopPropagation(); openVideo(featured.id); }}
                  className="featured-watch-button"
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
                  <span aria-hidden="true" style={{ display: "inline-block", width: 0, height: 0, borderTop: "7px solid transparent", borderBottom: "7px solid transparent", borderLeft: "11px solid #17110A", marginRight: 9, verticalAlign: "middle" }} />
                  <span className="watch-label-desktop">視聴する</span>
                  <span className="watch-label-mobile" style={{ display: "none" }}>視聴する</span>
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
              {featured.trailer_url && (
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); window.location.href = `/watch/${featured.id}?trailer=1`; }}
                  style={{ padding: "13px 20px", background: "rgba(12,12,12,0.82)", color: "#fff", border: "1px solid rgba(255,255,255,0.72)", borderRadius: 3, fontSize: 14, fontWeight: 700, cursor: "pointer" }}
                >
                  <span aria-hidden="true" style={{ display: "inline-block", width: 0, height: 0, borderTop: "6px solid transparent", borderBottom: "6px solid transparent", borderLeft: "9px solid #fff", marginRight: 8, verticalAlign: "middle" }} />
                  予告編を再生
                </button>
              )}
            </div>
          </div>

          {featuredVideos.length > 1 && (
            <>
              <div
                aria-label="メインビジュアルの切り替え"
                style={{
                  position: "absolute",
                  left: "50%",
                  bottom: 17,
                  transform: "translateX(-50%)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  zIndex: 4,
                }}
              >
                {featuredVideos.map((video, index) => (
                  <button
                    key={video.id}
                    type="button"
                    aria-label={`${index + 1}番目のメインビジュアルを表示`}
                    aria-current={index === activeFeaturedIndex ? "true" : undefined}
                    onClick={(event) => { event.stopPropagation(); selectFeatured(index); }}
                    style={{
                      width: index === activeFeaturedIndex ? 24 : 9,
                      height: 9,
                      padding: 0,
                      border: "none",
                      borderRadius: 99,
                      background: index === activeFeaturedIndex ? gold : "rgba(255,255,255,0.65)",
                      cursor: "pointer",
                      transition: "all 180ms ease",
                    }}
                  />
                ))}
              </div>
            </>
          )}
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
                    </div>

                    {renderReviewStars(video.id)}

                    {(video.release_year || video.content_type) && (
                      <p style={{ color: "#999999", fontSize: 12, margin: "0 0 5px" }}>
                        {video.release_year ? formatReleaseYear(video.release_year) : ""}
                        {video.release_year && video.content_type ? " ｜ " : ""}
                        {video.content_type || ""}
                      </p>
                    )}

                    {video.director && (
                      <p style={{ color: "#cccccc", fontSize: 12, margin: "0 0 5px" }}>
                        監督：{video.director}
                      </p>
                    )}

                    <p style={{ color: "#aaaaaa", fontSize: 12, margin: "0 0 12px" }}>
                      {formatTime(watchedSeconds)}まで視聴
                    </p>

                    <button
                      type="button"
                      onClick={() => removeContinueWatching(video.id)}
                      disabled={removingProgressId === video.id}
                      style={{
                        width: "100%",
                        padding: "9px 6px",
                        background: "#171717",
                        color: removingProgressId === video.id ? "#777" : "#cccccc",
                        border: "1px solid #555555",
                        borderRadius: 4,
                        cursor: removingProgressId === video.id ? "wait" : "pointer",
                        fontSize: 12,
                        opacity: removingProgressId === video.id ? 0.6 : 1,
                      }}
                    >
                      {removingProgressId === video.id
                        ? "削除中..."
                        : "× 視聴途中から削除"}
                    </button>
                  </div>
                ))}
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

        <div style={{ display: "flex", gap: 10, marginBottom: 22, flexWrap: "wrap" }}>
          {([
            { value: "published", label: "配信中" },
            { value: "upcoming", label: "まもなく配信開始" },
            { value: "mylist", label: "マイリスト" },
            { value: "ranking", label: "今週のランキング" },
          ] as const).map((tab) => (
            <button key={tab.value} type="button" onClick={() => setSelectedAvailability(tab.value)} aria-pressed={selectedAvailability === tab.value}
              style={{ padding: "11px 24px", borderRadius: 5, border: selectedAvailability === tab.value ? `1px solid ${gold}` : "1px solid #444444", background: selectedAvailability === tab.value ? gold : "#151515", color: selectedAvailability === tab.value ? "#080808" : "#cccccc", cursor: "pointer", fontSize: 14, fontWeight: 700 }}>
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 9, overflowX: "auto", paddingBottom: 8, marginBottom: 18, WebkitOverflowScrolling: "touch" }}>
          {genreOptions.map((genre) => (
            <button key={genre} type="button" onClick={() => setSelectedGenre(genre)} aria-pressed={selectedGenre === genre}
              style={{ flex: "0 0 auto", padding: "9px 17px", borderRadius: 22, border: selectedGenre === genre ? `1px solid ${gold}` : "1px solid #444444", background: selectedGenre === genre ? gold : "#171717", color: selectedGenre === genre ? "#080808" : "#cccccc", cursor: "pointer", fontSize: 13, fontWeight: selectedGenre === genre ? 700 : 500, whiteSpace: "nowrap" }}>
              {genre}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, marginBottom: 24, flexWrap: "wrap" }}>
          <label htmlFor="works-sort" style={{ color: "#aaaaaa", fontSize: 13 }}>
            並び替え
          </label>
          <select
            id="works-sort"
            value={selectedSort}
            onChange={(event) => setSelectedSort(event.target.value)}
            style={{
              minWidth: 170,
              padding: "10px 12px",
              background: "#171717",
              border: "1px solid #444444",
              color: "#ffffff",
              borderRadius: 4,
              fontSize: 13,
            }}
          >
            <option value="newest">新着</option>
            <option value="rating">評価が高い順</option>
            <option value="yearDesc">公開年が遅い順</option>
            <option value="yearAsc">公開年が早い順</option>
          </select>
        </div>

        {selectedAvailability === "mylist" ? (
          filteredMyListVideos.length === 0 ? (
            <p style={{ color: "#aaaaaa", padding: "30px 0" }}>{myListVideos.length === 0 ? "マイリストに登録した作品はありません。" : "条件に一致する作品はありません。"}</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
              {Array.from(new Set(filteredMyListVideos.map((video) => video.content_type?.trim() || "その他"))).map((contentType) => (
                <div key={contentType}>
                  <div style={{ display: "flex", alignItems: "center", gap: 11, margin: "0 0 16px" }}>
                    <span style={{ display: "block", width: 4, height: 23, borderRadius: 3, background: gold, boxShadow: "0 0 10px rgba(214,173,85,0.28)" }} />
                    <h3 style={{ fontSize: 20, lineHeight: 1.2, margin: 0, color: "#f5f1e8", fontWeight: 800, letterSpacing: "0.09em" }}>{contentType}</h3>
                    <span style={{ height: 3, flex: 1, background: "linear-gradient(90deg, rgba(214,173,85,0.55), rgba(214,173,85,0))" }} />
                  </div>
                  <div style={horizontalRow}>
                    {filteredMyListVideos.filter((video) => (video.content_type?.trim() || "その他") === contentType).map((video) => renderVideoCard(video))}
                  </div>
                </div>
              ))}
            </div>
          )
         ) : selectedAvailability === "ranking" ? (
          <div style={{ position: "relative", overflow: "hidden", padding: "clamp(22px, 4vw, 48px)", borderRadius: 18, border: "1px solid rgba(214,173,85,0.42)", background: "radial-gradient(ellipse at 50% 0%, rgba(214,173,85,0.20), transparent 58%), linear-gradient(145deg, #1b1811 0%, #0d0d0d 48%, #17130b 100%)", boxShadow: "0 18px 55px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.07)" }}>
            <div style={{ textAlign: "center", marginBottom: 34 }}>
              <p style={{ color: gold, fontSize: 11, letterSpacing: "0.42em", fontWeight: 800, margin: "0 0 12px" }}>hamazon prime / WEEKLY TOP 10</p>
              <h2 style={{ color: "#f7e7bd", fontSize: "clamp(29px, 5vw, 48px)", letterSpacing: "0.12em", fontWeight: 900, margin: 0, textShadow: "0 3px 22px rgba(214,173,85,0.28)" }}>今週のランキング</h2>
              <div style={{ width: 110, height: 2, margin: "18px auto 14px", background: "linear-gradient(90deg, transparent, #D6AD55, transparent)" }} />
              <p style={{ color: "#c4b99f", fontSize: 13, margin: 0 }}>過去7日間に多く視聴された人気作品 TOP10</p>
            </div>
            {weeklyRanking.length === 0 ? (
              <p style={{ color: "#aaa", textAlign: "center", padding: "35px 0" }}>今週のランキングはまだありません。</p>
            ) : (
              <div style={{ ...horizontalRow, gap: 20, padding: "8px 2px 20px" }}>
                {weeklyRanking.map((item, index) => {
                  const rank = index + 1;
                  const medal = rank === 1 ? "#f4d27c" : rank === 2 ? "#c9d0d8" : rank === 3 ? "#c88b59" : "#d6ad55";
                  return (
                    <div key={item.video.id} style={{ flex: "0 0 175px", minWidth: 0, position: "relative", scrollSnapAlign: "start", paddingTop: 8 }}>
                      <div style={{ position: "absolute", zIndex: 3, top: 0, left: 8, minWidth: 39, height: 39, padding: "0 7px", display: "grid", placeItems: "center", borderRadius: "50%", background: rank <= 3 ? medal : "rgba(15,15,15,0.97)", border: rank <= 3 ? "1px solid " + medal : "1px solid rgba(214,173,85,0.75)", color: rank <= 3 ? "#17120a" : "#e5c77f", fontSize: 18, fontWeight: 900, boxShadow: "0 3px 14px rgba(0,0,0,0.5)" }}>{rank}</div>
                      {renderVideoCard(item.video)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
) : selectedAvailability === "published" ? (
          filteredVideos.length === 0 ? (
            <p style={{ color: "#aaaaaa", padding: "30px 0" }}>配信中の作品はまだありません。</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
              {publishedGenreGroups.map(([genre, genreVideos]) => (
                <div key={genre}>
                  <div style={{ display: "flex", alignItems: "center", gap: 11, margin: "0 0 16px" }}><span style={{ display: "block", width: 4, height: 23, borderRadius: 3, background: gold, boxShadow: "0 0 10px rgba(214,173,85,0.28)" }} /><h3 style={{ fontSize: 20, lineHeight: 1.2, margin: 0, color: "#f5f1e8", fontWeight: 800, letterSpacing: "0.09em", textShadow: "0 1px 8px rgba(0,0,0,0.45)" }}>{genre}</h3><span style={{ height: 3, flex: 1, background: "linear-gradient(90deg, rgba(214,173,85,0.55), rgba(214,173,85,0))" }} /></div>
                  <div style={horizontalRow}>
                    {genreVideos.map((video) => renderVideoCard(video))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          filteredUpcomingVideos.length === 0 ? (
            <p style={{ color: "#aaaaaa", padding: "30px 0" }}>配信予定の作品はまだありません。</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
              {upcomingGenreGroups.map(([genre, genreVideos]) => (
                <div key={genre}>
                  <div style={{ display: "flex", alignItems: "center", gap: 11, margin: "0 0 16px" }}><span style={{ display: "block", width: 4, height: 23, borderRadius: 3, background: gold, boxShadow: "0 0 10px rgba(214,173,85,0.28)" }} /><h3 style={{ fontSize: 20, lineHeight: 1.2, margin: 0, color: "#f5f1e8", fontWeight: 800, letterSpacing: "0.09em", textShadow: "0 1px 8px rgba(0,0,0,0.45)" }}>{genre}</h3><span style={{ height: 1, flex: 1, background: "linear-gradient(90deg, rgba(214,173,85,0.42), rgba(214,173,85,0))" }} /></div>
                  <div style={horizontalRow}>
                    {genreVideos.map((video) => renderUpcomingVideoCard(video))}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {selectedAvailability === "published" && (
        <section style={{ marginTop: 58, paddingTop: 34, borderTop: "1px solid rgba(214,173,85,0.28)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
            <span style={{ display: "block", width: 4, height: 27, borderRadius: 3, background: gold, boxShadow: "0 0 12px rgba(214,173,85,0.35)" }} />
            <div>
              <p style={{ color: gold, fontSize: 10, letterSpacing: "0.28em", fontWeight: 800, margin: "0 0 4px" }}>WEEKLY TOP 10</p>
              <h2 style={{ color: "#f5f1e8", fontSize: 23, margin: 0, letterSpacing: "0.06em" }}>今週のランキング</h2>
            </div>
            <span style={{ height: 2, flex: 1, background: "linear-gradient(90deg, rgba(214,173,85,0.55), rgba(214,173,85,0))" }} />
          </div>
          {weeklyRanking.length === 0 ? (
            <p style={{ color: "#aaaaaa", padding: "12px 0" }}>今週のランキングはまだありません。</p>
          ) : (
            <div style={horizontalRow}>
              {weeklyRanking.map((item, index) => {
                const rank = index + 1;
                const medal = rank === 1 ? "#f4d27c" : rank === 2 ? "#c9d0d8" : rank === 3 ? "#c88b59" : "#d6ad55";
                return (
                  <div key={item.video.id} style={{ ...horizontalCard, position: "relative", paddingTop: 5 }}>
                    <div style={{ position: "absolute", zIndex: 3, top: 0, left: 8, minWidth: 38, height: 38, padding: "0 7px", display: "grid", placeItems: "center", borderRadius: "50%", background: rank <= 3 ? medal : "rgba(15,15,15,0.96)", border: rank <= 3 ? "1px solid " + medal : "1px solid rgba(214,173,85,0.65)", color: rank <= 3 ? "#17120a" : "#e5c77f", fontSize: 17, fontWeight: 900, boxShadow: "0 3px 14px rgba(0,0,0,0.45)" }}>{rank}</div>
                    {renderVideoCard(item.video)}
                  </div>
                );
              })}
            </div>
          )}
        </section>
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
