"use client";
import { useEffect, useRef, useState } from "react";
import { useFullscreen, useHotkeys } from "@mantine/hooks";
import {
  ArrowDown,
  ArrowUp,
  ChevronLast,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Trash2,
  Volume2,
  Megaphone,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import type { Party } from "@prisma/client";
import type { KaraokeParty, Limits } from "party";
import { useRoom } from "./use-room";
import { QrCode } from "./qr-code";
import { Player } from "./player";
import { SongSearch } from "./song-search";
import { CreateParty } from "./create-party";
import Link from "next/link";

export type RoomProps = { party: Party; initialPlaylist: KaraokeParty };
const fields = [
  ["people", "Participantes", 250],
  ["songs", "Músicas na fila", 150],
  ["perPerson", "Por pessoa", 100],
  ["minutes", "Minutos por vídeo", 120],
  ["interval", "Segundos entre buscas", 120],
  ["days", "Dias de cache", 30],
] as const;
const clock = (n: number) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
function Settings({
  value,
  send,
}: {
  value: Limits;
  send: (o: object) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="k-card">
      <button
        className="flex items-center gap-2 font-bold"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <SlidersHorizontal size={18} /> Ajustes da festa {open ? "−" : "+"}
      </button>
      {open && (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const s = { ...value };
            for (const [id] of fields) s[id] = Number(form.get(id));
            send({ type: "settings", settings: s });
            setOpen(false);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            {fields.map(([id, label, max]) => (
              <label key={id}>
                {label}
                <input
                  name={id}
                  type="number"
                  required
                  min={id === "interval" ? 0 : 1}
                  max={max}
                  defaultValue={value[id]}
                />
              </label>
            ))}
          </div>
          <button className="k-btn primary">Salvar limites</button>
          <button
            type="button"
            className="k-btn danger"
            onClick={() => {
              if (
                confirm(
                  "Encerrar a festa para todos? A sala não poderá ser reaberta.",
                )
              )
                send({ type: "close" });
            }}
          >
            Encerrar festa
          </button>
        </form>
      )}
    </div>
  );
}

export function Room({
  party,
  initialPlaylist,
  tv = false,
}: RoomProps & { tv?: boolean }) {
  const room = party.hash!;
  const { data, send, control, token, connected, error, invite, setInvite } =
    useRoom(room, tv, !!initialPlaylist.legacy || initialPlaylist.closed);
  const [showQR, setShowQR] = useState(false);
  const [drag, setDrag] = useState("");
  const { ref, toggle, fullscreen } = useFullscreen();
  const state = data?.state ?? initialPlaylist,
    q = state.playlist,
    current = q[0],
    settings = state.settings;
  const admin = !!data?.admin,
    own = !!current && current.owner === data?.me,
    can = admin || own;
  const status = data?.status,
    entry = current?.entry;
  const play = (action: string, volume?: number) =>
    send({ type: "control", entry, action, volume });
  const next = !!q[1] && q[1].owner === data?.me;
  const previous = useRef("");
  useEffect(() => {
    if (!current || !connected || tv) return;
    const key = current.entry + String(next);
    if (key === previous.current) return;
    previous.current = key;
    if (own) toast.success("É a sua vez de cantar!");
    else if (next) toast("Prepare-se! Você canta a seguir.");
  }, [current, connected, own, next, tv]);
  useHotkeys([
    [
      "f",
      () => {
        if (tv) void toggle();
      },
    ],
    [
      "Space",
      () => {
        if (tv && current) play(status?.playing ? "pause" : "play");
      },
    ],
    [
      "ArrowRight",
      () => {
        if (tv && current) send({ type: "skip", entry });
      },
    ],
  ]);
  if (state.closed)
    return (
      <main className="k-home">
        <h1>Festa encerrada</h1>
        <p>Obrigado por cantar com a gente!</p>
        <Link className="k-btn" href="/">
          Criar outra festa
        </Link>
      </main>
    );
  if (state.legacy)
    return (
      <main className="k-home">
        <h1>{party.name}</h1>
        <p>
          Esta festa é da versão anterior. Crie uma nova sala com a fila salva
          para vincular os controles.
        </p>
        <CreateParty source={room} initial={party.name} />
        {q.map((v) => (
          <p key={v.entry}>
            {v.title} · {v.singerName}
          </p>
        ))}
      </main>
    );
  if (error || !data)
    return (
      <main className="k-home">
        <p>{error || "Conectando à festa…"}</p>
        {error && (
          <Link className="k-btn" href={"/join/" + room}>
            Entrar como convidado
          </Link>
        )}
      </main>
    );
  const join = location.origin + "/join/" + room;
  const change = (s: Partial<Limits>) =>
    send({ type: "settings", settings: { ...settings, ...s } });
  const move = (id: string, to: number) =>
    send({ type: "move", entry: id, to });
  return (
    <main className={"k-room " + (tv ? "tv" : "mobile")}>
      <header>
        <div>
          <small>
            {tv ? "TELA DA FESTA" : admin ? "ADMINISTRADOR" : "CONVIDADO"} ·{" "}
            {room}
          </small>
          <h1>{party.name}</h1>
        </div>
        <span className="k-badge">
          {!connected
            ? "Reconectando…"
            : !data.online
              ? "TV desconectada"
              : data.count + " na festa"}
        </span>
      </header>
      <div className="k-grid">
        <div className="k-column">
          {tv && (
            <section className="k-screen" ref={ref}>
              <Player video={current} control={control} send={send} />
              {!current && (
                <div className="k-empty">
                  <QrCode size={184} url={join} />
                  <h2>Escolha a primeira música</h2>
                  <p>
                    Leia o QR com o celular ou entre com o código <b>{room}</b>
                  </p>
                </div>
              )}
              {fullscreen && current && (
                <div className="absolute left-2 top-2">
                  <button
                    className="k-btn bg-black/70"
                    onClick={() => setShowQR(!showQR)}
                  >
                    {showQR ? "Ocultar QR" : "Convidar"}
                  </button>
                  {showQR && <QrCode size={158} url={join} />}
                </div>
              )}
              <button
                className="k-btn k-max"
                aria-label="Tela cheia"
                onClick={toggle}
              >
                {fullscreen ? <Minimize /> : <Maximize />}
              </button>
            </section>
          )}
          {current && (
            <section className="k-card k-now">
              <small>
                {own
                  ? "É SUA VEZ"
                  : next
                    ? "PREPARE-SE · VOCÊ É O PRÓXIMO"
                    : "TOCANDO AGORA"}
              </small>
              <h2>{current.title}</h2>
              <p>{current.singerName}</p>
              <progress
                value={status?.time ?? 0}
                max={
                  (status?.duration ? status.duration : current.seconds) ?? 1
                }
              />
              <div className="flex justify-between">
                <small>{clock(status?.time ?? 0)}</small>
                <small>
                  {clock(status?.duration ? status.duration : current.seconds)}
                </small>
              </div>
              {status?.failed ? (
                <p>O YouTube recusou a reprodução. Você pode pular o vídeo.</p>
              ) : (
                status?.blocked && (
                  <p>Toque em iniciar na TV para liberar o som.</p>
                )
              )}
              {can && (
                <div className="k-actions">
                  <button
                    className="k-btn"
                    aria-label="Voltar 10 segundos"
                    onClick={() => play("back")}
                  >
                    −10 s
                  </button>
                  <button
                    className="k-btn primary"
                    aria-label={status?.playing ? "Pausar" : "Tocar"}
                    onClick={() => play(status?.playing ? "pause" : "play")}
                  >
                    {status?.playing ? <Pause /> : <Play />}
                  </button>
                  <button
                    className="k-btn"
                    aria-label="Avançar 10 segundos"
                    onClick={() => play("forward")}
                  >
                    +10 s
                  </button>
                  <button
                    className="k-btn"
                    title="Reiniciar música"
                    aria-label="Reiniciar música"
                    onClick={() => play("restart")}
                  >
                    <RotateCcw size={19} />
                  </button>
                  <button
                    className="k-btn"
                    aria-label="Pular música"
                    title="Pular música"
                    onClick={() => {
                      if (confirm("Pular esta música?"))
                        send({ type: "skip", entry });
                    }}
                  >
                    <SkipForward size={20} />
                  </button>
                </div>
              )}
              {admin && (
                <div className="mt-3 flex items-center gap-3">
                  <Volume2 />
                  <input
                    aria-label="Volume da TV"
                    type="range"
                    min="0"
                    max="100"
                    value={status?.volume ?? 100}
                    onChange={(e) => play("volume", Number(e.target.value))}
                  />
                  {q.length > 1 && (
                    <button
                      className="k-btn"
                      onClick={() => send({ type: "postpone", entry })}
                    >
                      <ChevronLast size={16} />
                      Adiar
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
          {tv && (
            <section className="k-card flex flex-wrap items-center gap-4">
              <QrCode size={92} url={join} />
              <div className="flex-1">
                <small>QR DOS CONVIDADOS</small>
                <a href={join} className="break-all underline">
                  {join}
                </a>
                <button
                  className="k-btn mt-3"
                  onClick={() => send({ type: "pair" })}
                >
                  Vincular administrador
                </button>
              </div>
            </section>
          )}
          {!tv && (
            <button className="k-btn" onClick={() => send({ type: "horn" })}>
              <Megaphone size={18} /> Buzinar
            </button>
          )}
          {admin && <Settings value={settings} send={send} />}
        </div>
        <div className="k-column">
          {settings.locked && (
            <p className="k-badge">Pedidos pausados pelo administrador</p>
          )}
          {(!settings.locked || admin) && (
            <SongSearch room={room} token={token} queue={q} />
          )}
          <section className="k-card">
            <h2>
              Fila · {q.length}/{settings.songs}
            </h2>
            {admin && (
              <div className="k-actions mb-3">
                <button
                  className="k-btn"
                  onClick={() => change({ locked: !settings.locked })}
                >
                  {settings.locked ? "Liberar pedidos" : "Pausar pedidos"}
                </button>
                <button
                  className="k-btn"
                  aria-pressed={settings.orderByFairness}
                  onClick={() =>
                    change({ orderByFairness: !settings.orderByFairness })
                  }
                >
                  {settings.orderByFairness
                    ? "Fila justa ✓"
                    : "Ativar fila justa"}
                </button>
              </div>
            )}
            {admin && (
              <small>Ao mover uma música, a ordem passa a ser manual.</small>
            )}
            {!q.length && <p>A fila está vazia.</p>}
            {q.map((v, i) => (
              <div
                key={v.entry}
                className="k-row"
                draggable={admin && i > 0}
                onDragStart={() => setDrag(v.entry)}
                onDragEnd={() => setDrag("")}
                onDragOver={(e) => {
                  if (admin && i) e.preventDefault();
                }}
                onDrop={() => {
                  if (admin && i && drag) move(drag, i);
                }}
              >
                <span className="k-index">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <strong>{v.title}</strong>
                  <small>
                    {v.singerName}
                    {v.owner === data.me ? " · Você" : ""}
                    {i === 0 ? " · Agora" : ""}
                  </small>
                </div>
                {i > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {admin && (
                      <>
                        {i > 1 && (
                          <button
                            className="k-btn mini"
                            aria-label="Subir"
                            onClick={() => move(v.entry, i - 1)}
                          >
                            <ArrowUp size={17} />
                          </button>
                        )}
                        {i < q.length - 1 && (
                          <button
                            className="k-btn mini"
                            aria-label="Descer"
                            onClick={() => move(v.entry, i + 1)}
                          >
                            <ArrowDown size={17} />
                          </button>
                        )}
                      </>
                    )}
                    {(admin || v.owner === data.me) && (
                      <button
                        className="k-btn mini danger"
                        aria-label="Remover"
                        onClick={() => send({ type: "remove", entry: v.entry })}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>
      </div>
      {tv && invite && (
        <div className="k-dialog" role="dialog" aria-modal="true">
          <div className="k-card grid justify-items-center gap-4 text-center">
            <h2>Vincular administrador</h2>
            {invite.name ? (
              <>
                <p>
                  Autorizar <b>{invite.name}</b> a controlar esta festa?
                </p>
                <button
                  className="k-btn primary"
                  onClick={() => {
                    send({ type: "approve", code: invite.code });
                    setInvite(undefined);
                  }}
                >
                  Autorizar
                </button>
              </>
            ) : (
              <>
                <QrCode size={210} url={join + "#admin=" + invite.code} />
                <p>QR privado de uso único. Expira em 60 segundos.</p>
              </>
            )}
            <button
              className="k-btn"
              onClick={() => {
                send({ type: "cancel" });
                setInvite(undefined);
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
