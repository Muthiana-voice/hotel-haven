import { createFileRoute } from '@tanstack/react-router';
import { InfoPage } from '@/components/InfoPage';

export const Route = createFileRoute('/cookies')({
  head: () => ({ meta: [{ title: 'Política de Cookies — LUV CONECT' }, { name: 'description', content: 'Informação sobre cookies e armazenamento local na LUV CONECT.' }] }),
  component: CookiesPage,
});

function CookiesPage() {
  return <InfoPage
    eyebrow='Preferências e funcionamento'
    title='Política de Cookies'
    intro='A LUV CONECT pode utilizar cookies e tecnologias semelhantes, incluindo armazenamento local no navegador, para manter a plataforma funcional e recordar algumas preferências.'
    updated='7 de Dezembro de 2026'
    sections={[
      { title: 'O que são cookies', paragraphs: ['Cookies são pequenos ficheiros guardados pelo navegador. Tecnologias de armazenamento local permitem guardar determinadas informações no dispositivo, sem necessariamente utilizar um cookie.'] },
      { title: 'Para que os utilizamos', bullets: ['Manter a autenticação e a segurança da sessão.', 'Recordar preferências e escolhas feitas na plataforma.', 'Guardar funcionalidades locais, como favoritos, comparação de hotéis e pesquisas recentes, quando suportadas pelo navegador.'] },
      { title: 'Cookies de terceiros', paragraphs: ['Alguns serviços tecnológicos integrados na plataforma podem utilizar tecnologias próprias necessárias à prestação dos seus serviços. Esta página não declara a utilização de cookies publicitários ou de análise que não tenham sido efectivamente implementados.'] },
      { title: 'Como gerir', paragraphs: ['O utilizador pode consultar, limitar ou apagar cookies e dados de sites nas definições do navegador. A remoção de dados essenciais pode terminar a sessão ou impedir o funcionamento de algumas funcionalidades.'] },
      { title: 'Actualizações', paragraphs: ['Esta política pode ser actualizada quando forem introduzidas novas funcionalidades ou tecnologias. Consulte esta página para conhecer a versão em vigor.'] },
    ]}
  />;
}
