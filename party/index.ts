import type * as Party from "partykit/server";
import { z } from "zod";
import { moveInQueue } from "~/utils/playlist";

const num = (max: number, min = 1) => z.number().int().min(min).max(max);
const limits = z.object({
  people: num(250),
  songs: num(150),
  perPerson: num(100),
  minutes: num(120),
  interval: num(120, 0),
  days: num(30),
  locked: z.boolean(),
  orderByFairness: z.boolean(),
});
export type Limits = z.infer<typeof limits>;
const defaults: Limits = {
  people: 100,
  songs: 100,
  perPerson: 3,
  minutes: 10,
  interval: 5,
  days: 7,
  locked: false,
  orderByFairness: true,
};
const track = z.object({
  id: z.string().regex(/^[\w-]{11}$/),
  title: z.string().max(250),
  seconds: num(86400),
});
export type VideoInPlaylist = z.infer<typeof track> & {
  owner: string;
  singerName: string;
  entry: string;
  playedAt: null;
};
export type KaraokeParty = {
  playlist: VideoInPlaylist[];
  settings: Limits;
  closed: boolean;
  legacy?: boolean;
};
type Private = {
  host: string;
  admins: string[];
  turns: Record<string, number>;
};
type Person = { token: string; id: string; name: string; screen: boolean };
const uuid = z.string().uuid();
const playback = z.object({
  playing: z.boolean(),
  time: z.number().min(0).max(86400),
  duration: z.number().min(0).max(86400),
  volume: num(100, 0),
  blocked: z.boolean(),
  failed: z.boolean().optional(),
});
export type Playback = z.infer<typeof playback>;
const msg = z.object({
  type: z.string(),
  token: uuid.optional(),
  name: z.string().trim().min(1).max(32).optional(),
  screen: z.boolean().optional(),
  code: uuid.optional(),
  entry: uuid.optional(),
  to: num(150).optional(),
  settings: limits.optional(),
  action: z
    .enum(["play", "pause", "back", "forward", "restart", "volume"])
    .optional(),
  volume: num(100, 0).optional(),
  status: playback.optional(),
});
const internal = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create"),
    token: uuid,
    copy: z
      .array(track.extend({ singerName: z.string().max(50) }))
      .max(150)
      .optional(),
  }),
  z.object({ type: z.literal("check"), token: uuid, search: z.boolean() }),
  z.object({ type: z.literal("add"), token: uuid, video: track }),
]);
const expiry = 30 * 86400000;
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
export default class Server implements Party.Server {
  constructor(readonly room: Party.Room) {}
  state?: KaraokeParty;
  auth?: Private;
  sessions = new Map<Party.Connection, Person>();
  lastSearch = new Map<string, number>();
  pair?: { code: string; until: number; candidate?: Person };
  lastHorn = 0;
  status?: Playback;
  async onStart() {
    this.state = await this.room.storage.get<KaraokeParty>("karaokeParty");
    this.auth = await this.room.storage.get<Private>("access");
    if (this.state && !this.auth) {
      this.state = {
        legacy: true,
        closed: false,
        settings: defaults,
        playlist: this.state.playlist
          .filter((v) => !v.playedAt)
          .map((v) => ({
            id: v.id,
            title: v.title.slice(0, 250),
            seconds: 0,
            singerName: v.singerName.slice(0, 50),
            owner: "",
            entry: crypto.randomUUID(),
            playedAt: null,
          })),
      };
    }
  }
  async onAlarm() {
    await this.room.storage.deleteAll();
    this.state = undefined;
    this.auth = undefined;
    this.sessions.clear();
    this.pair = undefined;
  }
  async save() {
    await this.room.storage.put({
      karaokeParty: this.state,
      access: this.auth,
    });
    await this.room.storage.setAlarm(Date.now() + expiry);
    this.sync();
  }
  isAdmin(p: Person) {
    return this.auth?.host === p.token || !!this.auth?.admins.includes(p.token);
  }
  send(c: Party.Connection, data: unknown) {
    try {
      c.send(JSON.stringify(data));
    } catch {
      this.sessions.delete(c);
    }
  }
  count() {
    return new Set(
      [...this.sessions.values()].filter((p) => !p.screen).map((p) => p.id),
    ).size;
  }
  sync() {
    const count = this.count(),
      online = [...this.sessions.values()].some((p) => p.screen);
    for (const [c, p] of this.sessions)
      this.send(c, {
        type: "state",
        state: this.state,
        me: p.id,
        admin: this.isAdmin(p),
        screen: p.screen,
        count,
        online,
        status: this.status,
      });
  }
  async onClose(c: Party.Connection) {
    if (this.sessions.delete(c)) this.sync();
  }
  async onConnect(c: Party.Connection) {
    if (!this.state) c.close(4004, "Sala indisponível");
  }
  async onMessage(raw: string, c: Party.Connection) {
    const state = this.state,
      auth = this.auth;
    const error = (message: string) => this.send(c, { type: "error", message });
    if (state?.closed) {
      this.send(c, { type: "state", state });
      return;
    }
    if (!state || !auth) return error("Festa antiga.");
    if (typeof raw !== "string" || raw.length > 4096) return;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = msg.safeParse(data);
    if (!parsed.success) return error("Comando inválido.");
    const m = parsed.data;
    if (m.type === "hello" && m.token && m.name && !this.sessions.has(c)) {
      const screen = !!m.screen && m.token === auth.host;
      if (m.screen && !screen)
        return error("Abra a tela no navegador que criou a festa.");
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(m.token),
      );
      const id = Array.from(new Uint8Array(digest).slice(0, 16), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
      if (
        !screen &&
        !Array.from(this.sessions.values()).some((p) => p.id === id) &&
        this.count() >= state.settings.people &&
        !auth.admins.includes(m.token)
      )
        return error("A festa atingiu o limite de participantes.");
      if (screen)
        for (const [old, p] of this.sessions)
          if (p.screen) {
            this.sessions.delete(old);
            old.close(4001, "Outra tela aberta");
          }
      this.sessions.set(c, { token: m.token, id, name: m.name, screen });
      this.sync();
      return;
    }
    const p = this.sessions.get(c);
    if (!p) return error("Entre na festa primeiro.");
    const admin = this.isAdmin(p),
      q = state.playlist,
      now = q[0];
    const deny = () => error("Sem permissão ou a música já mudou.");
    if (m.type === "pair" && p.screen) {
      this.pair = { code: crypto.randomUUID(), until: Date.now() + 60000 };
      this.send(c, { type: "invite", ...this.pair });
      return;
    }
    if (m.type === "cancel" && p.screen) {
      this.pair = undefined;
      return;
    }
    if (m.type === "claim") {
      if (
        !this.pair ||
        this.pair.until <= Date.now() ||
        this.pair.code !== m.code ||
        !!this.pair.candidate ||
        p.screen
      )
        return error("QR vencido ou já usado. Peça outro na TV.");
      this.pair.candidate = p;
      for (const [s, user] of this.sessions)
        if (user.screen)
          this.send(s, { type: "confirm", name: p.name, code: this.pair.code });
      this.send(c, { type: "notice", message: "Confirme a vinculação na TV." });
      return;
    }
    if (
      m.type === "approve" &&
      p.screen &&
      this.pair?.candidate &&
      m.code === this.pair.code &&
      this.pair.until > Date.now()
    ) {
      const candidate = this.pair.candidate;
      this.pair = undefined;
      if (!auth.admins.includes(candidate.token))
        auth.admins.push(candidate.token);
      this.send(c, { type: "notice", message: "Administrador vinculado." });
      await this.save();
      return;
    }
    if (m.type === "horn") {
      if (Date.now() - this.lastHorn > 5000) {
        this.lastHorn = Date.now();
        for (const [s, u] of this.sessions)
          if (u.screen) this.send(s, { type: "horn" });
      }
      return;
    }
    if (m.type === "settings" && admin && m.settings) {
      const reorder =
        !state.settings.orderByFairness && m.settings.orderByFairness;
      state.settings = m.settings;
      if (reorder) this.sort();
      await this.save();
      return;
    }
    if (m.type === "close" && admin) {
      state.closed = true;
      this.pair = undefined;
      await this.save();
      return;
    }
    if (!now || !m.entry) return deny();
    const i = q.findIndex((v) => v.entry === m.entry);
    if (i < 0) return deny();
    if (m.type === "status" && p.screen && i === 0 && m.status) {
      this.status = m.status;
      for (const s of this.sessions.keys())
        this.send(s, { type: "status", entry: now.entry, status: this.status });
      return;
    }
    if (
      m.type === "control" &&
      i === 0 &&
      (admin || now.owner === p.id) &&
      m.action &&
      (admin || m.action !== "volume")
    ) {
      const tv = [...this.sessions].find(([, u]) => u.screen);
      if (!tv) return error("A TV está desconectada.");
      this.send(tv[0], {
        type: "control",
        entry: m.entry,
        action: m.action,
        volume: m.volume,
      });
      return;
    }
    if (m.type === "move" && admin && i > 0 && m.to) {
      state.playlist = moveInQueue(q, q[i]!.id, m.to);
      state.settings.orderByFairness = false;
    } else if (m.type === "postpone" && admin && i === 0 && q.length > 1) {
      q.splice(1, 0, q.shift()!);
      this.status = undefined;
    } else if (
      m.type === "remove" &&
      i > 0 &&
      (admin || q[i]!.owner === p.id)
    ) {
      q.splice(i, 1);
    } else if (
      i === 0 &&
      ((m.type === "skip" && (admin || now.owner === p.id)) ||
        (m.type === "ended" && p.screen))
    ) {
      q.shift();
      this.status = undefined;
      auth.turns[now.owner] = (auth.turns[now.owner] ?? 0) + 1;
    } else return deny();
    await this.save();
  }
  sort() {
    const q = this.state!.playlist,
      turns = { ...this.auth!.turns };
    const ranks = new Map(
      q.map((v) => {
        const n = turns[v.owner] ?? 0;
        turns[v.owner] = n + 1;
        return [v.entry, n];
      }),
    );
    if (q.length > 1)
      this.state!.playlist = [
        q[0]!,
        ...q.slice(1).sort((a, b) => ranks.get(a.entry)! - ranks.get(b.entry)!),
      ];
  }
  async onRequest(req: Party.Request) {
    if (req.method === "GET")
      return this.state ? reply(this.state) : reply(null, 404);
    if (req.headers.has("Upgrade") || req.method !== "POST")
      return reply(null, 405);
    const parsed = internal.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(null, 400);
    const m = parsed.data;
    if (m.type === "create") {
      if (this.state) return reply(null, 409);
      this.auth = { host: m.token, admins: [], turns: {} };
      this.state = {
        playlist: (m.copy ?? []).map((v) => ({
          ...v,
          entry: crypto.randomUUID(),
          owner: crypto.randomUUID(),
          playedAt: null,
        })),
        settings: { ...defaults },
        closed: false,
      };
      await this.save();
      return reply(true);
    }
    const p = [...this.sessions.values()].find((u) => u.token === m.token);
    if (!p || !this.state || this.state.closed)
      return reply("Reconecte-se à festa.", 403);
    const { settings: s, playlist: q } = this.state;
    if (s.locked && !this.isAdmin(p))
      return reply("Pedidos pausados pelo administrador.", 403);
    if (m.type === "check") {
      if (m.search) {
        const wait = Math.ceil(
          ((this.lastSearch.get(p.id) ?? 0) + s.interval * 1000 - Date.now()) /
            1000,
        );
        if (wait > 0)
          return reply("Aguarde " + wait + " s para buscar novamente.", 429);
        this.lastSearch.set(p.id, Date.now());
      }
      return reply(s);
    }
    if (q.some((v) => v.id === m.video.id))
      return reply("Essa música já está na fila.", 409);
    if (q.length >= s.songs) return reply("Fila cheia.", 409);
    if (q.filter((v) => v.owner === p.id).length >= s.perPerson)
      return reply("Você atingiu o limite de músicas na fila.", 409);
    if (m.video.seconds > s.minutes * 60)
      return reply(
        "O vídeo ultrapassa o limite de " + s.minutes + " minutos.",
        409,
      );
    q.push({
      ...m.video,
      entry: crypto.randomUUID(),
      owner: p.id,
      singerName: p.name,
      playedAt: null,
    });
    if (s.orderByFairness) this.sort();
    await this.save();
    return reply(true);
  }
}
