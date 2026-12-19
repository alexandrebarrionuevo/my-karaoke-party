"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { KaraokeParty, Playback } from "party";
import { toast } from "sonner";
import { env } from "~/env";
import type { Command } from "./player";

type State = {
  state: KaraokeParty;
  me: string;
  admin: boolean;
  screen: boolean;
  count: number;
  online: boolean;
  status?: Playback;
};
type Invite = { code: string; until: number; name?: string };
type EventData =
  | ({ type: "state" } & State)
  | ({ type: "control" } & Command)
  | ({ type: "invite" } & Invite)
  | { type: "confirm"; name: string; code: string }
  | { type: "notice" | "error"; message: string }
  | { type: "status"; entry: string; status: Playback }
  | { type: "horn" };
export function useRoom(room: string, tv: boolean, inactive: boolean) {
  const socket = useRef<WebSocket | null>(null),
    control = useRef<((m: Command) => void) | null>(null);
  const [data, setData] = useState<State>(),
    [invite, setInvite] = useState<Invite>(),
    [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [connected, setConnected] = useState(false);
  const send = useCallback((o: object) => {
    if (socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(JSON.stringify(o));
  }, []);
  useEffect(() => {
    if (inactive) return;
    const key = (tv ? "tv:" : "guest:") + room;
    const secret = localStorage.getItem(key) ?? (tv ? "" : crypto.randomUUID());
    if (!secret) {
      setError("Abra a TV no navegador em que a festa foi criada.");
      return;
    }
    const name = tv ? "Anfitrião" : localStorage.getItem("karaoke-name");
    if (!name) {
      location.replace("/join/" + room + location.hash);
      return;
    }
    localStorage.setItem(key, secret);
    setToken(secret);
    let stopped = false,
      retry: ReturnType<typeof setTimeout>,
      joined = false;
    const open = () => {
      const url = new URL("/party/" + room, env.NEXT_PUBLIC_PARTYKIT_URL);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("_pk", crypto.randomUUID());
      const ws = new WebSocket(url);
      socket.current = ws;
      ws.onopen = () => {
        if (!stopped) send({ type: "hello", token: secret, name, screen: tv });
      };
      ws.onmessage = (e) => {
        if (stopped) return;
        const m = JSON.parse(String(e.data)) as EventData;
        switch (m.type) {
          case "state": {
            joined = true;
            setConnected(true);
            setError("");
            setData(m);
            const code = new URLSearchParams(location.hash.slice(1)).get(
              "admin",
            );
            if (code && !tv) {
              history.replaceState(null, "", location.pathname);
              send({ type: "claim", code });
            }
            break;
          }
          case "status":
            setData((d) =>
              d?.state.playlist[0]?.entry === m.entry
                ? { ...d, status: m.status }
                : d,
            );
            break;
          case "invite":
            setInvite(m);
            break;
          case "confirm":
            setInvite((i) => (i?.code === m.code ? { ...i, name: m.name } : i));
            break;
          case "control":
            control.current?.(m);
            break;
          case "horn":
            void new Audio("/sounds/buzzer.mp3")
              .play()
              .catch(() => toast("Buzina!"));
            break;
          case "notice":
            toast.success(m.message);
            break;
          case "error":
            if (!joined) setError(m.message);
            else toast.error(m.message);
            break;
        }
      };
      ws.onclose = (e) => {
        if (stopped) return;
        setConnected(false);
        joined = false;
        if (e.code === 4001 || e.code === 4004) {
          setData(undefined);
          setError("Tela aberta em outra janela ou sala indisponível.");
          return;
        }
        retry = setTimeout(open, 1800);
      };
    };
    open();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.current?.close();
    };
  }, [room, tv, inactive, send]);
  useEffect(() => {
    if (!invite) return;
    const t = setTimeout(
      () => setInvite(undefined),
      Math.max(0, invite.until - Date.now()),
    );
    return () => clearTimeout(t);
  }, [invite]);
  return { data, send, control, token, connected, error, invite, setInvite };
}
