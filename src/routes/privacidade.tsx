import { createFileRoute } from '@tanstack/react-router';
import { InfoPage } from '@/components/InfoPage';

export const Route = createFileRoute('/privacidade')({
  head: () => ({ meta: [{ title: 'Política de Privacidade — LUV CONECT' }, { name: 'description', content: 'Como a LUV CONECT recolhe, utiliza e protege os dados pessoais.' }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <InfoPage
    eyebrow='Transparência e confiança'
    title='Política de Privacidade'
    intro='Esta política explica, em linguagem simples, como a LUV CONECT trata os dados pessoais utilizados para criar contas, pesquisar alojamentos e gerir reservas em Moçambique.'
    updated='7 de Dezembro de 2026'
    sections={[
      { title: 'Dados que podemos recolher', paragraphs: ['Podemos tratar os dados fornecidos pelo utilizador ao criar ou actualizar uma conta, incluindo nome, apelido, endereço de e-mail e número de WhatsApp. Quando faz uma reserva, tratamos também os dados necessários para identificar a reserva, como hotel, quarto, datas de entrada e saída, número de hóspedes e estado da reserva.'] },
      { title: 'Finalidades do tratamento', bullets: ['Criar e gerir contas de utilizador e manter a sessão iniciada.', 'Apresentar hotéis, pesquisar disponibilidade e permitir a criação e acompanhamento de reservas.', 'Permitir que o hotel seleccionado receba os dados necessários para analisar e confirmar a reserva e contactar o hóspede.', 'Prevenir utilização abusiva, proteger a plataforma, resolver problemas técnicos e cumprir obrigações legais aplicáveis.'] },
      { title: 'Partilha de dados', paragraphs: ['Os dados necessários à execução de uma reserva são partilhados com o hotel escolhido, incluindo os dados de contacto necessários para a confirmação. A LUV CONECT pode recorrer a fornecedores tecnológicos que apoiam o alojamento, autenticação, armazenamento e funcionamento da plataforma, limitando o acesso ao necessário para prestar esses serviços. Não comercializamos os dados pessoais dos utilizadores.'] },
      { title: 'Conservação e segurança', paragraphs: ['Conservamos os dados pelo período necessário à gestão da conta, das reservas, à resolução de reclamações e ao cumprimento de obrigações legais. Aplicamos medidas técnicas e organizativas destinadas a proteger os dados contra acesso, alteração, perda ou divulgação não autorizados. Nenhum sistema ligado à Internet pode, contudo, garantir segurança absoluta.'] },
      { title: 'Direitos dos utilizadores', paragraphs: ['O utilizador pode solicitar informação sobre os seus dados, pedir a correcção de dados incorrectos ou apresentar um pedido de eliminação, quando legalmente admissível. Alguns dados podem ter de ser conservados para cumprir obrigações legais ou demonstrar a execução de uma reserva. Os pedidos devem ser apresentados através dos canais oficiais de contacto da LUV CONECT.'] },
      { title: 'Menores', paragraphs: ['A plataforma destina-se a pessoas que podem celebrar validamente contratos de alojamento nos termos da legislação aplicável. Um menor deve utilizar a plataforma com o envolvimento e autorização do seu representante legal, quando necessário.'] },
      { title: 'Alterações a esta política', paragraphs: ['Podemos actualizar esta política para reflectir alterações legais, técnicas ou operacionais. A versão publicada nesta página é a que deve ser consultada.'] },
    ]}
  />;
}
