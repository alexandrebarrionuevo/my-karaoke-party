import Image from "next/image";
import { CreateParty } from "~/components/create-party";
import logo from "~/assets/my-karaoke-party-logo.png";
import Link from "next/link";
export default function Home() {
  return (
    <main className="k-home">
      <Image src={logo} width={380} alt="My Karaoke Party" priority />
      <CreateParty />
      <Link className="k-btn" href="/join">
        Entrar com código
      </Link>
      <Link className="text-sm underline" href="/terms-of-service">
        Termos de uso
      </Link>
    </main>
  );
}
