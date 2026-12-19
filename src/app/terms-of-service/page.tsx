import Link from "next/link";
export const metadata = { title: "Termos de uso" };
export default function Terms() {
  return (
    <article
      lang="pt-BR"
      className="container prose mx-auto rounded-lg bg-slate-100 p-6 shadow-lg lg:prose-xl sm:my-8"
    >
      <h1>Termos de uso</h1>
      <p>
        O My Karaoke Party permite buscar e reproduzir vídeos de karaokê do
        YouTube. Ao usar o aplicativo, você aceita estes termos. Caso discorde,
        interrompa o uso.
      </p>
      <h2>Uso pessoal e privado</h2>
      <p>
        Use o aplicativo apenas para diversão em casa ou em encontros privados,
        sem fins comerciais. É proibido usá-lo em bares, restaurantes, clubes,
        locais abertos ao público ou eventos que cobrem ingresso. Você não pode
        cobrar nem receber compensação pelo uso do aplicativo ou pela
        organização de eventos com ele. Também é proibido o uso profissional,
        inclusive em serviços de karaokê e produção de eventos.
      </p>
      <h2>Direitos autorais e execução pública</h2>
      <p>
        Você é responsável por cumprir a legislação de direitos autorais e de
        execução pública e por obter as licenças e permissões necessárias das
        entidades competentes. O aplicativo não fornece essas licenças.
      </p>
      <h2>Responsabilidades</h2>
      <p>
        Respeite as leis e os regulamentos aplicáveis. É proibido usar o
        aplicativo para fins ilegais, prejudicar ou sobrecarregar o serviço,
        interferir no uso de outras pessoas ou tentar acessar o aplicativo, os
        servidores e os dados sem autorização.
      </p>
      <h2>Limitação de responsabilidade</h2>
      <p>
        O My Karaoke Party não se responsabiliza por usos ilegais ou não
        autorizados. Você concorda em indenizar e isentar os criadores e
        operadores de reivindicações, prejuízos e responsabilidades resultantes
        de uso contrário a estes termos.
      </p>
      <p>
        O aplicativo é fornecido como está, sem garantias expressas ou
        implícitas. Não há garantia de operação contínua, sem falhas ou livre de
        componentes nocivos.
      </p>
      <h2>Alterações</h2>
      <p>
        Os termos podem mudar a qualquer momento. As alterações entram em vigor
        quando publicadas. Continuar usando o serviço depois disso significa
        aceitar as mudanças.
      </p>
      <h2>Contato</h2>
      <p>
        Dúvidas sobre os termos originais podem ser enviadas para{" "}
        <a href="mailto:hello@mykaraoke.party">hello@mykaraoke.party</a>.
      </p>
      <Link href="/">Voltar ao início</Link>
    </article>
  );
}
