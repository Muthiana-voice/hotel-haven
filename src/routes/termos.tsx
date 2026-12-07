import { createFileRoute } from '@tanstack/react-router';
import { InfoPage } from '@/components/InfoPage';

export const Route = createFileRoute('/termos')({
  head: () => ({ meta: [{ title: 'Termos de Utilização — LUV CONECT' }, { name: 'description', content: 'Condições de utilização da plataforma LUV CONECT.' }] }),
  component: TermsPage,
});

function TermsPage() {
  return <InfoPage
    eyebrow='Condições da plataforma'
    title='Termos de Utilização'
    intro='Ao aceder ou utilizar a LUV CONECT, o utilizador aceita estas condições. Leia-as antes de criar uma conta ou efectuar uma reserva.'
    updated='7 de Dezembro de 2026'
    sections={[
      { title: 'O que é a LUV CONECT', paragraphs: ['A LUV CONECT é uma plataforma digital que permite pesquisar, comparar e solicitar reservas em hotéis e outros estabelecimentos de alojamento em Moçambique. A plataforma facilita o contacto entre hóspedes e estabelecimentos; não é, por si só, o proprietário ou operador dos alojamentos apresentados.'] },
      { title: 'Conta e informações correctas', paragraphs: ['O utilizador deve fornecer informações verdadeiras, completas e actualizadas, proteger as credenciais de acesso e comunicar qualquer utilização não autorizada da conta. A conta é pessoal e não devem ser partilhadas credenciais com terceiros.'] },
      { title: 'Pesquisa e reservas', paragraphs: ['A disponibilidade, os preços, as comodidades e as condições de alojamento são apresentados com base nas informações disponibilizadas pelo estabelecimento. O envio de um pedido de reserva não significa confirmação automática: a reserva permanece pendente até ser analisada e confirmada pelo hotel. O utilizador deve consultar a informação da reserva e aguardar a confirmação do estabelecimento.'] },
      { title: 'Preços e pagamentos', paragraphs: ['Os preços são apresentados em meticais (MZN), salvo indicação expressa em contrário. Na modalidade actualmente disponibilizada, o pagamento é efectuado directamente no hotel, de acordo com as condições comunicadas pelo estabelecimento. A LUV CONECT não recebe nem processa, nesta fase, pagamentos online de estadias. Não efectue pagamentos a terceiros que se apresentem como representantes da plataforma sem confirmação através dos canais oficiais.'] },
      { title: 'Cancelamentos e alterações', paragraphs: ['Pedidos de alteração ou cancelamento devem respeitar as condições comunicadas pelo hotel e indicadas para a reserva. A aceitação, eventuais custos e reembolsos são da responsabilidade do estabelecimento, sem prejuízo dos direitos que a legislação aplicável reconheça ao consumidor.'] },
      { title: 'Responsabilidades do hotel e do hóspede', paragraphs: ['O estabelecimento é responsável pela prestação do alojamento, pela exactidão das informações que fornece, pela disponibilidade, pela qualidade dos serviços e pelo cumprimento das obrigações legais aplicáveis. O hóspede deve respeitar as regras do estabelecimento, apresentar informações correctas e cumprir as condições da reserva.'] },
      { title: 'Utilização permitida', bullets: ['Não utilizar a plataforma para fins ilícitos, fraudulentos ou abusivos.', 'Não tentar aceder a contas, sistemas ou dados de terceiros sem autorização.', 'Não introduzir conteúdos maliciosos, interferir com o funcionamento da plataforma ou contornar medidas de segurança.', 'Não criar reservas fictícias nem fornecer dados de contacto falsos.'] },
      { title: 'Disponibilidade e alterações do serviço', paragraphs: ['A LUV CONECT procura manter a plataforma disponível e actualizada, mas pode efectuar manutenção, corrigir erros, alterar funcionalidades ou suspender temporariamente o acesso. Não garantimos disponibilidade ininterrupta nem ausência total de erros.'] },
      { title: 'Lei aplicável e actualizações', paragraphs: ['Estes termos devem ser interpretados de acordo com a legislação aplicável em Moçambique. A versão publicada nesta página pode ser actualizada; a utilização continuada da plataforma após a publicação de alterações constitui aceitação dos termos revistos, na medida permitida por lei.'] },
    ]}
  />;
}
