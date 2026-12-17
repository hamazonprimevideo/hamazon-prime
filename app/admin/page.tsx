"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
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
  detail_image_url: string | null;
  detail_image_url_2: string | null;
  cast: string | null;
  staff: string | null;
  published: boolean;
  is_featured: boolean;
  release_date: string | null;
  release_year: number | null;
  duration_seconds: number | null;
  created_at: string;
};

type WatchEvent = {
  id: string;
  user_id: string;
  video_id: string;
  event_type: string;
  watched_seconds: number | null;
  created_at: string;
};

const GOLD = "#D6AD55";
const inputStyle = {
  padding: 13,
  background: "#191b22",
  color: "white",
  border: "1px solid #444",
  borderRadius: 5,
  width: "100%",
  boxSizing: "border-box" as const,
};

function getYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (parsed.hostname === "youtu.be") return parsed.pathname.slice(1).split("/")[0] || null;
    if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(parsed.hostname)) {
      if (parsed.pathname === "/watch") return parsed.searchParams.get("v");
      return parsed.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

function formatDuration(seconds: number | null) {
  if (seconds === null || seconds <= 0) return "";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (hours > 0) return minutes > 0 ? `${hours}時間${minutes}分` : `${hours}時間`;
  if (minutes > 0) return `${minutes}分`;
  return `${remainingSeconds}秒`;
}

export default function AdminPage() {
  const pathname = usePathname();
  const activePage = pathname === "/admin" ? "home" : pathname.split("/").filter(Boolean)[1] || "home";
  const [videos, setVideos] = useState<Video[]>([]);
  const [videoSearch, setVideoSearch] = useState("");
  const [watchEvents, setWatchEvents] = useState<WatchEvent[]>([]);
  const [period, setPeriod] = useState("7日間");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [genre, setGenre] = useState("");
  const [contentType, setContentType] = useState("映画");
  const [director, setDirector] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [trailerUrl, setTrailerUrl] = useState("");
  const [heroUrl, setHeroUrl] = useState("");
  const [detailImageUrl, setDetailImageUrl] = useState("");
  const [cast, setCast] = useState("");
  const [staff, setStaff] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [releaseScheduleMode, setReleaseScheduleMode] = useState<"date" | "soon">("date");
  const [releaseYear, setReleaseYear] = useState("");
  const [published, setPublished] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedPosterFile, setSelectedPosterFile] = useState<File | null>(null);
  const [selectedHeroFile, setSelectedHeroFile] = useState<File | null>(null);
  const [selectedDetailFile, setSelectedDetailFile] = useState<File | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState("");
  const [heroPreviewUrl, setHeroPreviewUrl] = useState("");
  const [message, setMessage] = useState("");
  const [analyticsMessage, setAnalyticsMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [featuredUpdating, setFeaturedUpdating] = useState(false);
  const youtubeId = getYouTubeId(videoUrl);

  useEffect(() => {
    refreshAll();
    const editId = new URLSearchParams(window.location.search).get("edit");
    if (editId) supabase.from("videos").select("*").eq("id", editId).single().then(({ data, error }) => {
      if (error) setMessage("編集する作品を読み込めませんでした：" + error.message);
      else if (data) startEdit(data as Video);
    });
  }, []);

  useEffect(() => {
    if (!selectedPosterFile) { setPosterPreviewUrl(""); return; }
    const url = URL.createObjectURL(selectedPosterFile);
    setPosterPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedPosterFile]);

  useEffect(() => {
    if (!selectedHeroFile) { setHeroPreviewUrl(""); return; }
    const url = URL.createObjectURL(selectedHeroFile);
    setHeroPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedHeroFile]);

  async function loadVideos() {
    const { data, error } = await supabase.from("videos").select("*").order("created_at", { ascending: false });
    if (error) setMessage("読み込みエラー：" + error.message);
    else setVideos((data ?? []) as Video[]);
  }

  async function loadAnalytics() {
    const { data, error } = await supabase.from("watch_events").select("*").order("created_at", { ascending: false });
    if (error) setAnalyticsMessage("視聴データの読み込みエラー：" + error.message);
    else { setWatchEvents(data ?? []); setAnalyticsMessage(""); }
  }

  async function refreshAll() { await Promise.all([loadVideos(), loadAnalytics()]); }

  function resetForm() {
    setTitle(""); setDescription(""); setGenre(""); setContentType("映画"); setDirector("");
    setDurationMinutes(""); setPosterUrl(""); setVideoUrl(""); setTrailerUrl(""); setHeroUrl("");
    setDetailImageUrl(""); setCast(""); setStaff("");
    setReleaseDate(""); setReleaseScheduleMode("date"); setReleaseYear(""); setPublished(false); setEditingId(null);
    setSelectedPosterFile(null); setSelectedHeroFile(null);
    setSelectedDetailFile(null);
    setPosterPreviewUrl(""); setHeroPreviewUrl("");
  }

  async function uploadImage(file: File): Promise<string | null> {
    const extension = file.name.split(".").pop() || "jpg";
    const filePath = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from("videos").upload(filePath, file);
    if (error) { setMessage("画像アップロードエラー：" + error.message); return null; }
    return supabase.storage.from("videos").getPublicUrl(filePath).data.publicUrl;
  }

  async function saveVideo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (videoUrl.trim() && !youtubeId) {
      setMessage("YouTubeの動画URLが正しくありません。URLを確認してください。"); return;
    }
    if (trailerUrl.trim() && !getYouTubeId(trailerUrl)) {
      setMessage("予告編のYouTube URLが正しくありません。URLを確認してください。"); return;
    }
    if (releaseYear.trim() && (!/^\d{4}$/.test(releaseYear.trim()) || Number(releaseYear) < 1800 || Number(releaseYear) > 2200)) {
      setMessage("公開年は4桁の西暦で入力してください。例：2024"); return;
    }
    setLoading(true); setMessage("");
    try {
      let uploadedPosterUrl = posterUrl || null;
      let uploadedHeroUrl = heroUrl || null;
      let uploadedDetailUrl = detailImageUrl || null;
      if (selectedPosterFile) {
        uploadedPosterUrl = await uploadImage(selectedPosterFile);
        if (!uploadedPosterUrl) throw new Error("ポスター画像のアップロードに失敗しました。");
      }
      if (selectedHeroFile) {
        uploadedHeroUrl = await uploadImage(selectedHeroFile);
        if (!uploadedHeroUrl) throw new Error("メインビジュアル画像のアップロードに失敗しました。");
      }
      if (selectedDetailFile) {
        uploadedDetailUrl = await uploadImage(selectedDetailFile);
        if (!uploadedDetailUrl) throw new Error("詳細画像1のアップロードに失敗しました。");
      }
      const videoData = {
        title, description, genre, content_type: contentType, director: director.trim() || null,
        poster_url: uploadedPosterUrl, video_url: videoUrl.trim() || null,
        trailer_url: trailerUrl.trim() || null,
        hero_url: uploadedHeroUrl,
        detail_image_url: uploadedDetailUrl,
        cast: cast.trim() || null, staff: staff.trim() || null,
        release_date: !published && releaseScheduleMode === "date" ? (releaseDate || null) : null,
        release_year: releaseYear.trim() ? Number(releaseYear) : null,
        duration_seconds: durationMinutes.trim() ? Math.round(Number(durationMinutes) * 60) : null,
        published,
      };
      const result = editingId
        ? await supabase.from("videos").update(videoData).eq("id", editingId)
        : await supabase.from("videos").insert(videoData);
      if (result.error) throw new Error("保存エラー：" + result.error.message);
      setMessage(editingId ? "作品を更新しました！" : "作品を登録しました！");
      resetForm();
      await loadVideos();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存に失敗しました。");
    } finally { setLoading(false); }
  }

  function startEdit(video: Video) {
    setEditingId(video.id); setTitle(video.title); setDescription(video.description ?? "");
    setGenre(video.genre ?? ""); setContentType(video.content_type ?? "映画"); setDirector(video.director ?? "");
    setDurationMinutes(video.duration_seconds ? String(Math.round(video.duration_seconds / 60)) : "");
    setPosterUrl(video.poster_url ?? ""); setVideoUrl(video.video_url ?? "");
    setTrailerUrl(video.trailer_url ?? "");
    setHeroUrl(video.hero_url ?? "");
    setDetailImageUrl(video.detail_image_url ?? "");
    setCast(video.cast ?? ""); setStaff(video.staff ?? "");
    setReleaseDate(video.release_date ?? "");
    setReleaseScheduleMode(video.release_date ? "date" : "soon");
    setReleaseYear(video.release_year != null ? String(video.release_year) : "");
    setPublished(video.published); setSelectedPosterFile(null); setSelectedHeroFile(null);
    setSelectedDetailFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function togglePublished(video: Video) {
    const { error } = await supabase.from("videos").update({ published: !video.published }).eq("id", video.id);
    if (error) setMessage("公開設定エラー：" + error.message);
    else { setMessage("公開設定を変更しました。"); await loadVideos(); }
  }

  // 作品ごとに独立して切り替え、ほかのメインビジュアル設定は変更しない
  async function toggleFeatured(video: Video) {
    if (featuredUpdating) return;
    const nextValue = !video.is_featured;
    setFeaturedUpdating(true);
    setMessage("");
    try {
      const { error } = await supabase
        .from("videos")
        .update({ is_featured: nextValue })
        .eq("id", video.id);
      if (error) throw error;

      setVideos((current) =>
        current.map((item) =>
          item.id === video.id ? { ...item, is_featured: nextValue } : item
        )
      );
      setMessage(
        nextValue
          ? `「${video.title}」をメインビジュアルに追加しました！`
          : `「${video.title}」をメインビジュアルから解除しました。`
      );
      await loadVideos();
    } catch (error) {
      const detail =
        error && typeof error === "object"
          ? [
              "message" in error ? String(error.message) : "",
              "code" in error ? "code: " + String(error.code) : "",
              "details" in error ? "details: " + String(error.details) : "",
              "hint" in error ? "hint: " + String(error.hint) : "",
            ].filter(Boolean).join(" / ")
          : error instanceof Error ? error.message : String(error);
      setMessage("メインビジュアル設定エラー：" + (detail || "原因不明の更新エラー"));
    } finally {
      setFeaturedUpdating(false);
    }
  }

  async function deleteVideo(id: string) {
    if (!window.confirm("この作品を削除します。よろしいですか？")) return;
    const { error } = await supabase.from("videos").delete().eq("id", id);
    if (error) setMessage("削除エラー：" + error.message);
    else { setMessage("作品を削除しました。"); await loadVideos(); }
  }

  const now = new Date();
  const startDate = new Date();
  if (period === "今日") startDate.setHours(0, 0, 0, 0);
  else if (period === "7日間") startDate.setDate(startDate.getDate() - 7);
  else if (period === "30日間") startDate.setDate(startDate.getDate() - 30);
  const filteredEvents = period === "全期間" ? watchEvents : watchEvents.filter(event =>
    new Date(event.created_at) >= startDate && new Date(event.created_at) <= now
  );
  const totalViews = filteredEvents.length;
  const uniqueUsers = new Set(filteredEvents.map(event => event.user_id)).size;
  const totalSeconds = filteredEvents.reduce((sum, event) => sum + (event.watched_seconds ?? 0), 0);
  const totalHours = (totalSeconds / 3600).toFixed(1);
  const hourlyViews = Array.from({ length: 24 }, (_, hour) => ({
    hour, count: filteredEvents.filter(event => new Date(event.created_at).getHours() === hour).length,
  }));
  const maxHourlyViews = Math.max(...hourlyViews.map(item => item.count), 1);
  const videoViews = videos.map(video => ({
    ...video, views: filteredEvents.filter(event => event.video_id === video.id).length,
  })).sort((a, b) => b.views - a.views);
  const currentFeatured = videos.filter(video => video.is_featured);

  const normalizedVideoSearch = videoSearch.trim().toLocaleLowerCase();
  const filteredVideos = videos.filter(video => {
    if (!normalizedVideoSearch) return true;
    return [video.title, video.genre, video.content_type, video.director, video.description].some(value => value && value.toLocaleLowerCase().includes(normalizedVideoSearch));
  });

  const sectionStyle = {
    marginTop: 45, padding: 25, background: "#111",
    border: "1px solid #393328", borderRadius: 10,
  };

  return (
    <main style={{ minHeight: "100vh", background: "#080808", color: "white", padding: "40px 6%", fontFamily: "Arial, sans-serif" }}>
      <h1 style={{ color: GOLD, marginBottom: 8 }}>hamazon prime</h1>
      <h2 style={{ marginTop: 0 }}>管理センター</h2>
      <p style={{ color: "#aaa", marginBottom: 28 }}>管理したい項目を選択してください。</p>
      <nav style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: 14, background: "#111", border: "1px solid #393328", borderRadius: 10, marginBottom: 28 }}>
        {[
          { key: "home", label: "管理ホーム", href: "/admin" },
          { key: "post", label: "投稿設定", href: "/admin/post" },
          { key: "featured", label: "メインビジュアル", href: "/admin/featured" },
          { key: "analytics", label: "視聴データ管理", href: "/admin/analytics" },
          { key: "videos", label: "登録作品管理", href: "/admin/videos" },
          { key: "catalog", label: "作品一覧へ", href: "/" },
        ].map(item => <a key={item.key} href={item.href} style={{ padding: "11px 16px", borderRadius: 6, border: item.key === "catalog" ? "1px solid " + GOLD : activePage === item.key ? "1px solid " + GOLD : "1px solid #444", background: item.key === "catalog" ? GOLD : activePage === item.key ? "#302718" : "#191b22", color: item.key === "catalog" ? "#080808" : activePage === item.key ? GOLD : "#ddd", textDecoration: "none", fontSize: 13, fontWeight: 700 }}>{item.label}</a>)}
      </nav>
      {activePage === "home" && (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginTop: 24 }}>
          {[
            { title: "投稿設定", description: "新しい作品の登録・作品情報の編集", href: "/admin/post", symbol: "＋" },
            { title: "メインビジュアル設定", description: "トップページに掲載する作品の管理", href: "/admin/featured", symbol: "★" },
            { title: "視聴データ管理", description: "視聴回数・視聴時間・時間帯別データ", href: "/admin/analytics", symbol: "▥" },
            { title: "登録作品管理", description: "作品一覧・公開状態の切り替え・削除", href: "/admin/videos", symbol: "▤" },
          ].map(item => <a key={item.href} href={item.href} style={{ display: "block", padding: 24, minHeight: 125, background: "#111", border: "1px solid #393328", borderRadius: 10, color: "white", textDecoration: "none" }}>
            <div style={{ color: GOLD, fontSize: 25, marginBottom: 14 }}>{item.symbol}</div>
            <strong style={{ fontSize: 17 }}>{item.title}</strong>
            <p style={{ color: "#999", fontSize: 13, lineHeight: 1.7, marginBottom: 0 }}>{item.description}</p>
          </a>)}
        </section>
      )}

      {activePage === "post" && (<>
      <section style={{ maxWidth: 700, marginTop: 35, padding: 25, background: "#111", borderRadius: 10, border: "1px solid #393328" }}>
        <h2>{editingId ? "作品情報を編集" : "新しい作品を登録"}</h2>
        <form onSubmit={saveVideo} style={{ display: "grid", gap: 18 }}>
          <label>作品名<input style={inputStyle} value={title} onChange={e => setTitle(e.target.value)} required /></label>
          <label>作品種別<select style={inputStyle} value={contentType} onChange={e => setContentType(e.target.value)}><option value="映画">映画</option><option value="MV">MV</option><option value="予告編">予告編</option><option value="ドラマ">ドラマ</option><option value="ドキュメンタリー">ドキュメンタリー</option><option value="その他">その他</option></select></label>
          <label>ジャンル<input style={inputStyle} value={genre} onChange={e => setGenre(e.target.value)} required /></label>
          <label>監督名<input style={inputStyle} value={director} onChange={e => setDirector(e.target.value)} placeholder="例：山田太郎" /></label>
          <label>作品の尺（分）<input type="number" min="1" step="1" style={inputStyle} value={durationMinutes} onChange={e => setDurationMinutes(e.target.value)} placeholder="例：120" /></label>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}>
            <h3 style={{ color: GOLD, marginTop: 0 }}>ポスター画像</h3>
            <p style={{ color: "#aaa", fontSize: 13, lineHeight: 1.8 }}>作品一覧に表示する縦長の画像です。2:3（例：1000 × 1500 px）を推奨します。</p>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setSelectedPosterFile(e.target.files?.[0] ?? null)} />
            {selectedPosterFile && <p style={{ color: "#62d69b", fontSize: 13 }}>選択中：{selectedPosterFile.name}</p>}
            {(posterPreviewUrl || posterUrl) ? <img src={posterPreviewUrl || posterUrl} alt="ポスター画像プレビュー" style={{ width: 180, maxWidth: "100%", aspectRatio: "2 / 3", objectFit: "cover", marginTop: 12, borderRadius: 6, display: "block" }} /> : <p style={{ color: "#777", fontSize: 12 }}>ポスター画像はまだ登録されていません。</p>}
          </div>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}>
            <h3 style={{ color: GOLD, marginTop: 0 }}>YouTube動画</h3>
            <p style={{ color: "#aaa", fontSize: 13, lineHeight: 1.8 }}>YouTubeに限定公開で投稿した動画のURLを貼り付けてください。例：https://www.youtube.com/watch?v=xxxxxxxxxxx メインビジュアル専用の作品として登録する場合は、空欄でも保存できます。</p>
            <input type="url" style={inputStyle} value={videoUrl} onChange={e => setVideoUrl(e.target.value)} placeholder="動画を再生する作品の場合のみ入力してください" />
            {youtubeId ? <div style={{ marginTop: 15 }}><p style={{ color: "#62d69b", fontSize: 13 }}>YouTube動画URLを確認しました。</p><img src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`} alt="YouTubeサムネイル" style={{ width: "100%", maxWidth: 360, borderRadius: 6 }} /></div> : <p style={{ color: "#777", fontSize: 12 }}>YouTube URLは任意です。メインビジュアル専用の場合は空欄にしてください。</p>}
          </div>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}>
            <h3 style={{ color: GOLD, marginTop: 0 }}>予告編動画</h3>
            <p style={{ color: "#aaa", fontSize: 13, lineHeight: 1.8 }}>予告編として再生するYouTube URLを入力してください。公開前・非公開の作品にも登録できます。URLを登録した作品には、ホーム画面に「予告編を再生」ボタンが表示されます。</p>
            <input type="url" style={inputStyle} value={trailerUrl} onChange={e => setTrailerUrl(e.target.value)} placeholder="例：https://youtu.be/xxxxxxxxxxx" />
            {trailerUrl.trim() && <p style={{ color: "#62d69b", fontSize: 13 }}>予告編URLを登録します。</p>}
          </div>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}>
            <h3 style={{ color: GOLD, marginTop: 0 }}>メインビジュアル画像</h3>
            <p style={{ color: "#aaa", fontSize: 13, lineHeight: 1.8 }}>トップページ上部に表示する横長の画像です。1920 × 1080 px（16:9）を推奨します。</p>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setSelectedHeroFile(e.target.files?.[0] ?? null)} />
            {selectedHeroFile && <p style={{ color: "#62d69b", fontSize: 13 }}>選択中：{selectedHeroFile.name}</p>}
            {(heroPreviewUrl || heroUrl) ? <img src={heroPreviewUrl || heroUrl} alt="メインビジュアルのプレビュー" style={{ width: "100%", marginTop: 12, borderRadius: 6 }} /> : <p style={{ color: "#777", fontSize: 12 }}>メインビジュアル画像はまだ登録されていません。</p>}
          </div>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}><h3 style={{ color: GOLD, marginTop: 0 }}>作品詳細画像（1枚）</h3><p style={{ color: "#aaa", fontSize: 13, lineHeight: 1.8 }}>作品詳細ページでキャスト・スタッフ名を重ねて表示する画像です。メインビジュアル画像とは別に1枚登録できます。</p><label>詳細画像<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setSelectedDetailFile(e.target.files?.[0] ?? null)} /></label>{selectedDetailFile && <p style={{ color: "#62d69b", fontSize: 13 }}>選択中：{selectedDetailFile.name}</p>}{detailImageUrl && <img src={detailImageUrl} alt="詳細画像" style={{ width: "100%", maxWidth: 520, marginTop: 10, borderRadius: 6 }} />}</div>
          <label>作品紹介文<textarea style={inputStyle} rows={4} value={description} onChange={e => setDescription(e.target.value)} /></label>
          <label>キャスト<textarea style={inputStyle} rows={4} value={cast} onChange={e => setCast(e.target.value)} placeholder={"例：主演：〇〇\n出演：〇〇"} /></label>
          <label>スタッフ<textarea style={inputStyle} rows={4} value={staff} onChange={e => setStaff(e.target.value)} placeholder={"例：監督：〇〇\n脚本：〇〇\n撮影：〇〇"} /></label>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}>
            <h3 style={{ color: GOLD, marginTop: 0 }}>公開年</h3>
            <p style={{ color: "#aaa", fontSize: 13 }}>作品そのものが公開された年を入力してください。配信開始日とは別の項目です。</p>
            <input type="number" min="1800" max="2200" step="1" value={releaseYear} onChange={e => setReleaseYear(e.target.value)} style={inputStyle} placeholder="例：2024" />
            {releaseYear && <p style={{ color: GOLD, fontSize: 14 }}>公開年：{releaseYear}年</p>}
          </div>

          <div style={{ padding: 18, background: "#191713", border: "1px solid #78633c", borderRadius: 8 }}>
            <h3 style={{ color: GOLD, marginTop: 0 }}>配信開始の表示</h3>
            <p style={{ color: "#aaa", fontSize: 13, lineHeight: 1.8 }}>非公開作品は、配信開始日を指定するか、日付を指定せず「まもなく配信開始」と表示するかを選べます。</p>
            <label style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
              <input type="radio" name="releaseScheduleMode" checked={releaseScheduleMode === "date"} onChange={() => setReleaseScheduleMode("date")} />
              配信開始日を入力する
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
              <input type="radio" name="releaseScheduleMode" checked={releaseScheduleMode === "soon"} onChange={() => { setReleaseScheduleMode("soon"); setReleaseDate(""); }} />
              日時を入れず「まもなく配信開始」と表示する
            </label>
            {releaseScheduleMode === "date" ? (
              <>
                <input type="date" value={releaseDate} onChange={e => setReleaseDate(e.target.value)} style={inputStyle} />
                {releaseDate && <p style={{ color: GOLD, fontSize: 14 }}>配信開始予定：{Number(releaseDate.split("-")[1])}月{Number(releaseDate.split("-")[2])}日</p>}
              </>
            ) : (
              <p style={{ color: GOLD, fontSize: 14, marginBottom: 0 }}>表示：「まもなく配信開始」</p>
            )}
          </div>

          <label style={{ display: "flex", gap: 10, alignItems: "center" }}><input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} />公開する（作品一覧に表示する）</label>
          <p style={{ color: "#aaa", fontSize: 12, marginTop: -12 }}>配信前の作品はチェックを外したまま登録してください。メインビジュアルには設定できます。</p>
          <button type="submit" disabled={loading} style={{ padding: 15, background: GOLD, color: "#111", border: "none", borderRadius: 5, fontWeight: "bold", cursor: "pointer" }}>{loading ? "保存中..." : editingId ? "変更を保存する" : "作品を登録する"}</button>
          {editingId && <button type="button" onClick={resetForm} style={inputStyle}>編集をキャンセル</button>}
        </form>
      </section>

      </>)}

      {activePage === "featured" && (<>
      <section style={sectionStyle}>
        <h2 style={{ color: GOLD }}>メインビジュアル設定</h2>
        <p style={{ color: "#aaa" }}>現在、{currentFeatured.length}作品をメインビジュアルに設定しています。複数設定した作品は、トップページで手動スワイプして切り替えられます。</p>
        {currentFeatured.length > 0 ? currentFeatured.map(video => (
          <div key={video.id} style={{ padding: 15, marginTop: 14, background: "#191b22", borderRadius: 7 }}>
            <strong>{video.title}</strong>
            {video.release_year && <p style={{ color: GOLD, marginBottom: 5 }}>{video.release_year}年公開</p>}
            {video.release_date && <p style={{ color: GOLD, marginTop: 5 }}>{Number(video.release_date.split("-")[1])}月{Number(video.release_date.split("-")[2])}日 配信開始</p>}
            {video.hero_url ? <img src={video.hero_url} alt={video.title} style={{ width: "100%", maxWidth: 650, borderRadius: 8 }} /> : <p style={{ color: "#aaa" }}>この作品にはメインビジュアル画像が登録されていません。</p>}
            <button onClick={() => toggleFeatured(video)} disabled={featuredUpdating} style={{ ...inputStyle, marginTop: 12, cursor: featuredUpdating ? "wait" : "pointer", maxWidth: 320 }}>{featuredUpdating ? "更新中..." : "メインビジュアルから解除"}</button>
          </div>
        )) : <p style={{ color: "#aaa" }}>メインビジュアルはまだ設定されていません。</p>}

        <h3 style={{ marginTop: 30 }}>登録作品から追加・解除</h3>
        <p style={{ color: "#aaa", fontSize: 13 }}>公開中・配信予定を問わず、登録作品を複数選択できます。</p>
        {videos.map(video => (
          <div key={video.id} style={{ padding: 15, marginTop: 10, background: "#191b22", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <strong>{video.title}</strong>
              {video.release_year && <p style={{ color: GOLD, fontSize: 12, marginBottom: 0 }}>{video.release_year}年公開</p>}
              <p style={{ color: "#aaa", fontSize: 12, marginBottom: 0 }}>{video.published ? "公開中" : "配信予定・非公開"} ／ {video.hero_url ? "画像登録済み" : "画像未登録"}</p>
              {video.release_date && <p style={{ color: GOLD, fontSize: 12 }}>{Number(video.release_date.split("-")[1])}月{Number(video.release_date.split("-")[2])}日 配信開始</p>}
            </div>
            <button type="button" onClick={() => toggleFeatured(video)} disabled={featuredUpdating} style={{ padding: "10px 15px", background: video.is_featured ? "#555" : GOLD, color: video.is_featured ? "white" : "#111", border: "none", borderRadius: 5, cursor: featuredUpdating ? "wait" : "pointer", fontWeight: "bold" }}>
              {video.is_featured ? "設定中・クリックで解除" : "メインビジュアルに設定"}
            </button>
          </div>
        ))}
        {videos.length === 0 && <p style={{ color: "#aaa" }}>登録作品がありません。</p>}
      </section>

      </>)}

      {activePage === "analytics" && (<>
      <section style={{ ...sectionStyle, marginTop: 55 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div><h2 style={{ marginTop: 0 }}>視聴分析</h2><p style={{ color: "#aaa", fontSize: 13 }}>hamazon prime の視聴状況</p></div>
          <button onClick={refreshAll} style={{ padding: "10px 16px", background: GOLD, color: "#111", border: "none", borderRadius: 5, cursor: "pointer", fontWeight: "bold" }}>データを更新</button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 25 }}>
          {["今日", "7日間", "30日間", "全期間"].map(item => <button key={item} onClick={() => setPeriod(item)} style={{ padding: "11px 20px", borderRadius: 5, border: `1px solid ${GOLD}`, background: period === item ? GOLD : "#191b22", color: period === item ? "#111" : "white", fontWeight: "bold", cursor: "pointer" }}>{item}</button>)}
        </div>
        <p style={{ color: "#aaa", fontSize: 12, marginTop: 15 }}>集計期間：{period}</p>
        {analyticsMessage && <p style={{ color: "#ff7777" }}>{analyticsMessage}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 15, marginTop: 25 }}>
          {[
            { label: "総視聴回数", value: `${totalViews} 回` },
            { label: "視聴ユーザー数", value: `${uniqueUsers} 人` },
            { label: "総視聴時間", value: `${totalHours} 時間` },
            { label: "総再生時間", value: formatDuration(totalSeconds) },
          ].map(item => <div key={item.label} style={{ padding: 22, background: "#191b22", borderRadius: 8, border: "1px solid #333" }}><p style={{ color: "#aaa", fontSize: 13, margin: 0 }}>{item.label}</p><strong style={{ display: "block", fontSize: 27, color: GOLD, marginTop: 12 }}>{item.value}</strong></div>)}
        </div>

        <h3 style={{ marginTop: 40 }}>時間帯別の視聴回数</h3>
        <p style={{ color: "#aaa", fontSize: 12 }}>視聴を開始した時刻を1時間ごとに集計しています。</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 8, alignItems: "end", height: 180, marginTop: 25 }}>
          {hourlyViews.map(item => <div key={item.hour} style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 5 }}><span style={{ fontSize: 10, color: "#aaa" }}>{item.count}</span><div style={{ width: "75%", height: `${Math.max(4, item.count / maxHourlyViews * 115)}px`, background: GOLD, borderRadius: "4px 4px 0 0" }} /><span style={{ fontSize: 10, color: "#aaa" }}>{item.hour}</span></div>)}
        </div>

        <h3 style={{ marginTop: 40 }}>作品別の視聴回数</h3>
        <div style={{ display: "grid", gap: 12 }}>
          {videoViews.map(video => <div key={video.id} style={{ padding: 16, background: "#191b22", borderRadius: 7, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><span>{video.title}</span><strong style={{ color: GOLD }}>{video.views} 回</strong></div>)}
          {videos.length === 0 && <p style={{ color: "#aaa" }}>登録作品はありません。</p>}
        </div>
        {filteredEvents.length === 0 && <p style={{ color: "#aaa", marginTop: 20 }}>選択した期間の視聴データはありません。</p>}
      </section>

      </>)}

      {activePage === "videos" && (<>
      <section style={{ marginTop: 55 }}>
        <h2>登録済み作品（{filteredVideos.length} / {videos.length}作品）</h2>
        <div style={{ marginTop: 20, marginBottom: 20 }}>
          <input type="search" value={videoSearch} onChange={e => setVideoSearch(e.target.value)} placeholder="作品名・ジャンル・作品種別・監督名で検索" aria-label="登録作品を検索" style={{ ...inputStyle, maxWidth: 560, padding: 15, fontSize: 15, background: "#111", border: "1px solid #78633c" }} />
          {videoSearch && <button type="button" onClick={() => setVideoSearch("")} style={{ marginLeft: 10, padding: "12px 16px", background: "#292929", color: "#ddd", border: "1px solid #555", borderRadius: 5, cursor: "pointer" }}>検索をクリア</button>}
        </div>
        <div style={{ display: "grid", gap: 15, marginTop: 20 }}>
          {filteredVideos.map(video => (
            <div key={video.id} style={{ padding: 20, background: "#191b22", border: "1px solid #333", borderRadius: 8 }}>
              <strong style={{ fontSize: 17 }}>{video.title}</strong>
              <p style={{ color: "#aaa", fontSize: 13 }}>{video.genre ?? "ジャンル未設定"}{video.duration_seconds ? ` ｜ ${formatDuration(video.duration_seconds)}` : ""}</p>
              {video.release_year && <p style={{ color: GOLD, fontSize: 14 }}>公開年：{video.release_year}年</p>}
              {video.poster_url && <img src={video.poster_url} alt={video.title} style={{ width: 90, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: 5, marginBottom: 10 }} />}
              <p>公開状態：<span style={{ color: video.published ? "#62d69b" : GOLD }}>{video.published ? "公開中" : "非公開・配信予定"}</span></p>
              {video.release_date && <p style={{ color: GOLD, fontSize: 13 }}>{Number(video.release_date.split("-")[1])}月{Number(video.release_date.split("-")[2])}日 配信開始</p>}
              <p style={{ color: GOLD, fontSize: 12 }}>{video.is_featured ? "★ メインビジュアル設定中" : ""}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <button onClick={() => { window.location.href = "/admin/post?edit=" + video.id; }} style={inputStyle}>編集</button>
                <button onClick={() => togglePublished(video)} style={inputStyle}>{video.published ? "非公開にする" : "公開する"}</button>
                <button onClick={() => deleteVideo(video.id)} style={{ ...inputStyle, color: "#ff7777" }}>削除</button>
              </div>
            </div>
          ))}
          {videos.length === 0 && <p style={{ color: "#aaa" }}>登録された作品はありません。</p>}
          {videos.length > 0 && filteredVideos.length === 0 && <p style={{ color: "#aaa", padding: 20, background: "#111", borderRadius: 8 }}>該当する作品が見つかりません。別のキーワードで検索してください。</p>}
        </div>
      </section>
      </>)}

    </main>
  );
}
