import { notFound } from "next/navigation";
import { type KaraokeParty } from "party";
import { env } from "~/env";
import { api } from "~/trpc/server";
import { PartyScene } from "./party-scene";

type Props = {
  params: { hash: string };
};

export async function generateMetadata({ params }: Props) {
  const partyHash = params.hash;

  const party = await api.party.getByHash({ hash: partyHash });

  if (!party) {
    notFound();
  }

  return {
    title: party.name,
  };
}

export default async function PartyHashPage({ params }: Props) {
  const partyHash = params.hash;

  const party = await api.party.getByHash({ hash: partyHash });

  if (!party) {
    return <div>Festa não encontrada</div>;
  }

  const req = await fetch(
    `${process.env.PARTYKIT_INTERNAL_URL ?? env.NEXT_PUBLIC_PARTYKIT_URL}/party/${partyHash}`,
    {
      method: "GET",
      next: {
        revalidate: 0,
      },
    },
  );

  if (!req.ok) {
    if (req.status === 404) {
      notFound();
    } else {
      throw new Error("Não foi possível abrir a festa.");
    }
  }

  const playlist = (await req.json()) as KaraokeParty;

  return (
    <PartyScene key={party.hash} party={party} initialPlaylist={playlist} />
  );
}
