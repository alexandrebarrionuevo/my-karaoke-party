"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
export default function JoinScene({ partyHash }: { partyHash?: string }) {
  const [name, setName] = useState("");
  useEffect(() => {
    setName(localStorage.getItem("karaoke-name") ?? "");
  }, []);
  return (
    <main className="k-home">
      <form
        className="k-card grid w-full max-w-sm gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code")).trim();
          if (!name.trim()) return;
          localStorage.setItem("karaoke-name", name.trim());
          location.assign("/party/" + encodeURIComponent(code) + location.hash);
        }}
      >
        <h1 className="text-2xl font-bold">Entrar na festa</h1>
        <label>
          Código da festa
          <input
            name="code"
            required
            pattern="[a-zA-Z0-9]{6,32}"
            defaultValue={partyHash}
          />
        </label>
        <label>
          Seu nome
          <input
            required
            maxLength={28}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Como quer aparecer na fila?"
          />
        </label>
        <button className="k-btn primary">Entrar</button>
      </form>
      <Link href="/">Voltar ao início</Link>
    </main>
  );
}
