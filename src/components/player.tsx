"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import YouTube from "react-youtube";
import type { VideoInPlaylist, Playback } from "party";

export type Command = { action: string; volume?: number; entry: string };
type YT = {
  loadVideoById(id: string): void;
  stopVideo(): void;
  getPlayerState(): number;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(t: number, allow: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVolume(): number;
  isMuted(): boolean;
  unMute(): void;
  setVolume(n: number): void;
  getVideoData(): { video_id: string };
  addEventListener(name: string, cb: () => void): void;
};
const opts = {
  width: "100%",
  height: "100%",
  playerVars: { autoplay: 1, playsinline: 1, rel: 0, controls: 1 },
};
export function Player({
  video,
  send,
  control,
}: {
  video?: VideoInPlaylist;
  send: (data: object) => void;
  control: MutableRefObject<((m: Command) => void) | null>;
}) {
  const player = useRef<YT | null>(null);
  const [blocked, setBlocked] = useState(false),
    [failed, setFailed] = useState(false);
  const [first, setFirst] = useState(video?.id);
  const entry = video?.entry;
  useEffect(() => {
    setBlocked(false);
    setFailed(false);
    if (!video?.id) player.current?.stopVideo();
    else if (!first) setFirst(video.id);
    else if (player.current) player.current.loadVideoById(video.id);
  }, [entry, video?.id, first]);
  useEffect(() => {
    const report = () => {
      const y = player.current;
      if (!y || !entry || y.getVideoData()?.video_id !== video?.id) return;
      const status: Playback = {
        time: y.getCurrentTime() ?? 0,
        duration: y.getDuration() ?? 0,
        failed,
        volume: y.isMuted() ? 0 : Math.round(y.getVolume() ?? 100),
        playing: y.getPlayerState() === 1,
        blocked,
      };
      send({ type: "status", entry, status });
    };
    control.current = (m) => {
      const y = player.current;
      if (!y || !entry || m.entry !== entry) return;
      switch (m.action) {
        case "pause":
          y.pauseVideo();
          break;
        case "play":
          y.playVideo();
          break;
        case "restart":
          y.seekTo(0, true);
          y.playVideo();
          break;
        case "back":
        case "forward":
          y.seekTo(
            Math.max(0, y.getCurrentTime() + (m.action === "back" ? -10 : 10)),
            true,
          );
          break;
        case "volume":
          y.unMute();
          y.setVolume(m.volume ?? 100);
          break;
      }
    };
    const timer = setInterval(report, 1000);
    const fallback = setTimeout(() => {
      if (
        !failed &&
        entry &&
        player.current &&
        [-1, 5].includes(player.current.getPlayerState())
      )
        setBlocked(true);
    }, 4500);
    return () => {
      clearInterval(timer);
      clearTimeout(fallback);
      control.current = null;
    };
  }, [entry, video?.id, control, send, blocked, failed]);
  return (
    <div className={video ? "k-video" : "hidden"}>
      {first && (
        <YouTube
          videoId={first}
          className="h-full w-full"
          iframeClassName="w-full h-full"
          opts={opts}
          onReady={(e: { target: YT }) => {
            const y = e.target;
            player.current = y;
            y.addEventListener("onAutoplayBlocked", () => setBlocked(true));
            if (!video) y.stopVideo();
            else if (video.id !== first) y.loadVideoById(video.id);
            else y.playVideo();
          }}
          onPlay={() => {
            setFailed(false);
            setBlocked(false);
          }}
          onError={(e: { data: number }) => {
            console.info("YouTube", e.data);
            setBlocked(false);
            setFailed(true);
          }}
          onEnd={(e: { target: YT }) => {
            const y = e.target;
            if (entry && y.getVideoData()?.video_id === video?.id)
              send({ type: "ended", entry });
          }}
        />
      )}
      {blocked && !failed && (
        <button
          className="k-btn primary k-overlay"
          onClick={() => player.current?.playVideo()}
        >
          ▶ Iniciar karaokê com som
        </button>
      )}
      {failed && (
        <div className="k-overlay k-card">
          Este vídeo não pode ser reproduzido aqui.{" "}
          <a
            className="underline"
            href={"https://youtu.be/" + video?.id}
            target="_blank"
            rel="noreferrer"
          >
            Abrir no YouTube
          </a>{" "}
          <button
            className="k-btn"
            onClick={() => send({ type: "skip", entry })}
          >
            Pular
          </button>
        </div>
      )}
    </div>
  );
}
