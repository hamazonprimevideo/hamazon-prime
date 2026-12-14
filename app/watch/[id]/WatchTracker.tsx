
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

type Props = {
  databaseVideoId: string;
  youtubeVideoId: string;
  userId: string;
};

export default function WatchTracker({
  databaseVideoId,
  youtubeVideoId,
  userId,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const eventIdRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const totalWatchedRef = useRef(0);
  const lastPositionRef = useRef<number | null>(null);
  const durationRef = useRef(0);
  const playingRef = useRef(false);
  const savingRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const saveProgress = useCallback(async () => {
    if (!userId || !databaseVideoId) return;

    const position = Math.max(
      0,
      Math.floor(playerRef.current?.getCurrentTime?.() || 0)
    );

    const duration = Math.max(
      0,
      Math.floor(playerRef.current?.getDuration?.() || durationRef.current)
    );

    if (position > 0) {
      await supabase.from("watch_progress").upsert(
        {
          user_id: userId,
          video_id: databaseVideoId,
          watched_seconds: position,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,video_id" }
      );
    }

    if (eventIdRef.current) {
      await supabase
        .from("watch_events")
        .update({
          watched_seconds: totalWatchedRef.current,
          position_seconds: position,
          duration_seconds: duration,
          updated_at: new Date().toISOString(),
        })
        .eq("id", eventIdRef.current);
    }
  }, [databaseVideoId, userId]);

  const startSession = useCallback(async () => {
    if (eventIdRef.current || !userId || !databaseVideoId) return;

    const sessionId = crypto.randomUUID();
    sessionIdRef.current = sessionId;

    const position = Math.max(
      0,
      Math.floor(playerRef.current?.getCurrentTime?.() || 0)
    );

    const duration = Math.max(
      0,
      Math.floor(playerRef.current?.getDuration?.() || 0)
    );

    durationRef.current = duration;

    const { data, error } = await supabase
      .from("watch_events")
      .insert({
        user_id: userId,
        video_id: databaseVideoId,
        event_type: "play",
        watched_seconds: 0,
        session_id: sessionId,
        position_seconds: position,
        duration_seconds: duration,
        completed: false,
      })
      .select("id")
      .single();

    if (error) {
      console.error("視聴開始記録エラー:", error.message);
      sessionIdRef.current = null;
      return;
    }

    eventIdRef.current = data.id;
  }, [databaseVideoId, userId]);

  const flush = useCallback(async (completed = false) => {
    if (savingRef.current) return;

    savingRef.current = true;

    try {
      const position = Math.max(
        0,
        Math.floor(playerRef.current?.getCurrentTime?.() || 0)
      );

      const duration = Math.max(
        0,
        Math.floor(playerRef.current?.getDuration?.() || durationRef.current)
      );

      durationRef.current = duration;

      if (userId && databaseVideoId && position > 0) {
        const { error } = await supabase.from("watch_progress").upsert(
          {
            user_id: userId,
            video_id: databaseVideoId,
            watched_seconds: completed ? 0 : position,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,video_id" }
        );

        if (error) {
          console.error("視聴位置の保存エラー:", error.message);
        }
      }

      if (eventIdRef.current) {
        const updateData: {
          watched_seconds: number;
          position_seconds: number;
          duration_seconds: number;
          completed: boolean;
          event_type?: string;
          updated_at: string;
        } = {
          watched_seconds: totalWatchedRef.current,
          position_seconds: position,
          duration_seconds: duration,
          completed,
          updated_at: new Date().toISOString(),
        };

        if (completed) {
          updateData.event_type = "complete";
        }

        const { error } = await supabase
          .from("watch_events")
          .update(updateData)
          .eq("id", eventIdRef.current);

        if (error) {
          console.error("視聴イベント保存エラー:", error.message);
        }
      }
    } finally {
      savingRef.current = false;
    }
  }, [databaseVideoId, userId]);

  useEffect(() => {
    mountedRef.current = true;

    let destroyed = false;

    async function loadYouTubeAPI() {
      if (window.YT?.Player) return;

      await new Promise<void>((resolve) => {
        const previousCallback = window.onYouTubeIframeAPIReady;

        window.onYouTubeIframeAPIReady = () => {
          previousCallback?.();
          resolve();
        };

        const existingScript = document.querySelector(
          'script[src="https://www.youtube.com/iframe_api"]'
        );

        if (!existingScript) {
          const script = document.createElement("script");
          script.src = "https://www.youtube.com/iframe_api";
          document.head.appendChild(script);
        }
      });
    }

    async function initializePlayer() {
      await loadYouTubeAPI();

      if (destroyed || !containerRef.current || !window.YT?.Player) {
        return;
      }

      playerRef.current = new window.YT.Player(containerRef.current, {
        videoId: youtubeVideoId,
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, modestbranding: 1 },
        events: {
          onReady: (event: any) => {
            playerRef.current = event.target;
            durationRef.current = Math.floor(event.target.getDuration() || 0);
            setDuration(durationRef.current);
          },

          onStateChange: async (event: any) => {
            const YT = window.YT;

            if (event.data === YT.PlayerState.PLAYING) {
              playingRef.current = true;
              setIsPlaying(true);

              if (intervalRef.current) {
                clearInterval(intervalRef.current);
              }

              await startSession();

              if (destroyed) return;

              lastPositionRef.current = Math.floor(
                playerRef.current.getCurrentTime() || 0
              );

              intervalRef.current = setInterval(() => {
                if (!playingRef.current || !playerRef.current) return;

                const currentPosition = Math.floor(
                  playerRef.current.getCurrentTime() || 0
                );

                const previousPosition = lastPositionRef.current;

                if (previousPosition !== null) {
                  const difference = currentPosition - previousPosition;

                  if (difference > 0 && difference <= 7) {
                    totalWatchedRef.current += difference;
                  }
                }

                lastPositionRef.current = currentPosition;

                void flush(false);
              }, 5000);
            }

            if (event.data === YT.PlayerState.PAUSED) {
              playingRef.current = false;
              setIsPlaying(false);
              lastPositionRef.current = null;

              if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
              }

              void flush(false);
            }

            if (event.data === YT.PlayerState.ENDED) {
              playingRef.current = false;
              setIsPlaying(false);
              setCurrentTime(durationRef.current);

              if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
              }

              const duration = Math.floor(
                playerRef.current?.getDuration?.() || durationRef.current
              );

              if (duration > 0) {
                durationRef.current = duration;
              }

              void flush(true);
            }

            if (event.data === YT.PlayerState.BUFFERING) {
              lastPositionRef.current = Math.floor(
                playerRef.current?.getCurrentTime?.() || 0
              );
            }
          },
        },
      });
    }

    void initializePlayer();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void flush(false);
      }
    };

    const handlePageHide = () => {
      void flush(false);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      destroyed = true;
      mountedRef.current = false;
      playingRef.current = false;

      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }

      void flush(false);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
      window.removeEventListener("pagehide", handlePageHide);

      if (playerRef.current?.destroy) {
        playerRef.current.destroy();
      }
    };
  }, [youtubeVideoId, startSession, flush]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!playerRef.current) return;
      const now = Math.floor(playerRef.current.getCurrentTime?.() || 0);
      const total = Math.floor(playerRef.current.getDuration?.() || durationRef.current || 0);
      setCurrentTime(now);
      if (total > 0 && total !== duration) { durationRef.current = total; setDuration(total); }
    }, 500);
    return () => clearInterval(timer);
  }, [duration]);

  const formatTime = (seconds: number) => {
    const safe = Math.max(0, Math.floor(seconds || 0));
    return String(Math.floor(safe / 60)) + ":" + String(safe % 60).padStart(2, "0");
  };
  const seekTo = (value: number) => { if (!playerRef.current) return; playerRef.current.seekTo(value, true); setCurrentTime(value); };
  const togglePlay = () => { if (!playerRef.current) return; if (isPlaying) playerRef.current.pauseVideo(); else playerRef.current.playVideo(); };
  const toggleMute = () => { if (!playerRef.current) return; if (isMuted) playerRef.current.unMute(); else playerRef.current.mute(); setIsMuted(!isMuted); };

  return (
    <div style={{ width: "100%", background: "#080808", color: "#fff" }}>
      <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", background: "#000", overflow: "hidden" }}>
        <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      </div>
      <div style={{ padding: "15px 18px 13px", background: "#111", borderTop: "1px solid #292929" }}>
        <input aria-label="再生位置" type="range" min={0} max={Math.max(duration, 1)} step={1} value={Math.min(currentTime, duration || currentTime)} onChange={(event) => seekTo(Number(event.target.value))} style={{ width: "100%", accentColor: "#D6AD55", cursor: "pointer", display: "block", margin: "0 0 12px" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <button type="button" onClick={togglePlay} aria-label={isPlaying ? "一時停止" : "再生"} style={{ background: "none", border: 0, color: "#D6AD55", fontSize: 25, cursor: "pointer", padding: 0, width: 34 }}>{isPlaying ? "Ⅱ" : "▶"}</button>
          <button type="button" onClick={() => seekTo(Math.max(0, currentTime - 10))} style={{ background: "none", border: 0, color: "#ddd", fontSize: 13, cursor: "pointer" }}>↶ 10秒</button>
          <button type="button" onClick={() => seekTo(Math.min(duration, currentTime + 10))} style={{ background: "none", border: 0, color: "#ddd", fontSize: 13, cursor: "pointer" }}>10秒 ↷</button>
          <span style={{ color: "#aaa", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{formatTime(currentTime)} / {formatTime(duration)}</span>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={toggleMute} style={{ background: "none", border: 0, color: "#aaa", fontSize: 18, cursor: "pointer" }}>{isMuted ? "🔇" : "🔊"}</button>
        </div>
      </div>
    </div>
  );
}
