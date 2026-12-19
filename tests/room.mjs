import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:3000";
const wsbase = base.startsWith("https")
  ? base.replace("https", "wss")
  : "ws://127.0.0.1:1999";
async function post(path, input, ok = true) {
  const r = await fetch(base + "/api/trpc/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: input }),
  });
  const data = await r.json();
  if (ok && !r.ok) throw Error(path + ": " + data.error?.json?.message);
  if (!ok) assert(!r.ok, path + " should fail");
  return data.result?.data.json;
}
const { hash: room, token } = await post("party.create", {
  name: "Teste de permissões",
});
console.log("sala", room);
const all = [];
async function client(t = crypto.randomUUID(), screen = false, reject = false) {
  const ws = new WebSocket(
    wsbase + "/party/" + room + "?_pk=" + crypto.randomUUID(),
  );
  const messages = [];
  let state;
  const send = (o) => ws.send(JSON.stringify(o));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    messages.push(m);
    if (m.type === "state") state = m;
  };
  async function wait(predicate, n = 0) {
    for (let j = 0; j < 110; j++) {
      const v = messages.slice(n).find(predicate);
      if (v) return v;
      await new Promise((r) => setTimeout(r, 45));
    }
    throw Error(
      "timeout " +
        String(predicate) +
        " last " +
        messages.at(-1)?.type +
        " " +
        (messages.at(-1)?.message ?? ""),
    );
  }
  const c = {
    send,
    ws,
    token: t,
    get s() {
      return state;
    },
    async run(o, type = "state") {
      const n = messages.length;
      send(o);
      return wait((m) => m.type === type, n);
    },
    async until(fn) {
      for (let j = 0; j < 100; j++) {
        if (fn(state)) return;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw Error("timeout " + fn);
    },
    messages,
    wait,
  };
  all.push(c);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  await c.run(
    { type: "hello", name: "João", screen, token: t },
    reject ? "error" : "state",
  );
  return c;
}
const add = (c, id, ok = true) =>
  post("youtube.add", { room, token: c.token, id }, ok);
const videos = ["tfhwXKd1W_o", "TGXkdU9S0OU", "MgKF9o-rN_k", "9K7rZv5WT9Y"];
try {
  const tv = await client(token, true),
    one = await client(),
    two = await client(),
    admin = await client();
  await client(crypto.randomUUID(), true, true);
  assert.notEqual(one.s.me, two.s.me);
  assert(!one.s.admin);
  await one.run({ type: "close" }, "error");
  await one.run({ type: "pair" }, "error");
  const { code } = await tv.run({ type: "pair" }, "invite");
  await admin.run({ type: "claim", code }, "notice");
  await two.run({ type: "claim", code }, "error");
  assert(!admin.s.admin);
  await tv.run({ type: "approve", code });
  await admin.until((s) => s.admin);
  await two.run({ type: "claim", code }, "error");
  const set = async (o) => {
    const settings = { ...tv.s.state.settings, ...o };
    await admin.run({ type: "settings", settings });
    await tv.until((s) =>
      Object.entries(o).every(([k, v]) => s.state.settings[k] === v),
    );
  };
  await set({ people: 3, minutes: 1 });
  await client(crypto.randomUUID(), false, true);
  await add(one, videos[0], false);
  await set({ minutes: 10, perPerson: 1 });
  console.log("papéis, uso único, lotação e duração OK");
  await add(one, videos[0]);
  await add(one, videos[1], false);
  await add(two, videos[0], false);
  await set({ perPerson: 3, songs: 3 });
  await add(one, videos[1]);
  await add(two, videos[2]);
  await tv.until((s) => s.state.playlist.length === 3);
  await add(two, videos[3], false);
  const list = () => tv.s.state.playlist;
  assert.deepEqual(
    list().map((v) => v.id),
    [videos[0], videos[2], videos[1]],
  );
  const [a, b, c] = list();
  await two.run({ type: "remove", entry: c.entry }, "error");
  await two.run({ type: "move", entry: b.entry, to: 2 }, "error");
  await two.run({ type: "skip", entry: a.entry }, "error");
  await two.run({ type: "control", entry: a.entry, action: "pause" }, "error");
  await one.run(
    { type: "control", entry: a.entry, action: "volume", volume: 20 },
    "error",
  );
  for (const action of [
    "play",
    "pause",
    "forward",
    "back",
    "restart",
    "volume",
  ]) {
    const n = tv.messages.length;
    (action === "volume" ? admin : one).send({
      type: "control",
      action,
      entry: a.entry,
      volume: 30,
    });
    await tv.wait((m) => m.type === "control" && m.action === action, n);
  }
  await admin.run({ type: "move", entry: c.entry, to: 1 });
  await tv.until(
    (s) =>
      s.state.playlist[1].entry === c.entry &&
      !s.state.settings.orderByFairness,
  );
  await admin.run({ type: "postpone", entry: a.entry });
  await tv.until((s) => s.state.playlist[0].entry === c.entry);
  await one.run({ type: "skip", entry: a.entry }, "error");
  await one.run({ type: "skip", entry: c.entry });
  await tv.until((s) => s.state.playlist[0].entry === a.entry);
  await two.run({ type: "remove", entry: b.entry });
  await tv.until((s) => s.state.playlist.length === 1);
  await tv.run({ type: "ended", entry: a.entry });
  await tv.until((s) => !s.state.playlist.length);
  console.log("fila, permissões, comandos, adiamento, pulo e fim OK");
  await set({ locked: true });
  await add(one, videos[2], false);
  await set({ locked: false, interval: 60 });
  const query = { room, token: one.token, keyword: "Evidências" };
  const results = await post("youtube.search", query);
  assert(results.length);
  await post("youtube.search", query, false);
  console.log("bloqueio, busca e intervalo OK", results.length);
  await admin.run({ type: "close" });
  await tv.until((s) => s.state.closed);
  await add(one, videos[0], false);
  console.log("encerramento OK");
} finally {
  all.forEach((c) => c.ws.close());
}
