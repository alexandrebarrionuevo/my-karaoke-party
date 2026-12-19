"use client";
import { useState } from "react";
import { decode } from "html-entities";
import { Search, Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { api } from "~/trpc/react";
import type { VideoInPlaylist } from "party";

export function SongSearch({
  room,
  token,
  queue,
}: {
  room: string;
  token: string;
  queue: VideoInPlaylist[];
}) {
  const [keyword, set] = useState("");
  const search = api.youtube.search.useMutation({ retry: false });
  const add = api.youtube.add.useMutation({
    retry: false,
    onSuccess: () => toast.success("Música adicionada à fila!"),
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className="k-card">
      <h2>Pedir música</h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!search.isPending) search.mutate({ room, token, keyword });
        }}
      >
        <input
          type="search"
          aria-label="Buscar música ou link"
          placeholder="Artista, música ou link do YouTube"
          required
          minLength={2}
          maxLength={300}
          value={keyword}
          onChange={(e) => set(e.target.value)}
        />
        <button
          className="k-btn primary"
          aria-label="Buscar"
          disabled={search.isPending}
        >
          <Search size={20} />
        </button>
      </form>
      {search.isPending && <p role="status">Buscando…</p>}
      {search.error && <p role="alert">{search.error.message}</p>}
      {search.data?.length === 0 && <p>Nenhum vídeo encontrado.</p>}
      {search.data && (
        <div className="k-results">
          {search.data.map((v) => {
            const id = v.id.videoId,
              has = queue.some((item) => item.id === id);
            return (
              <div className="k-row" key={id}>
                <span
                  className="k-cover"
                  style={{
                    backgroundImage:
                      "url(https://i.ytimg.com/vi/" + id + "/mqdefault.jpg)",
                  }}
                />
                <div className="min-w-0 flex-1">
                  <strong>{decode(v.snippet.title)}</strong>
                  <small>{v.snippet.channelTitle}</small>
                </div>
                <button
                  className="k-btn"
                  disabled={has || add.isPending}
                  aria-label={
                    has ? "Já na fila" : "Adicionar " + v.snippet.title
                  }
                  onClick={() => add.mutate({ room, token, id })}
                >
                  {has ? <Check /> : <Plus />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
