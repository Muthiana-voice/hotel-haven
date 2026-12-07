import { createFileRoute } from '@tanstack/react-router';
import { InfoPage } from '@/components/InfoPage';

export const Route = createFileRoute('/ajuda')({
  head: () => ({ meta: [{ title: 'Ajuda e Apoio — LUV CONECT' }, { name: 'description', content: 'Respostas às dúvidas mais comuns sobre pesquisa, contas e reservas.' }] }),
  component: HelpPage,
});

function HelpPage() {
  return <InfoPage
    eyebrow='Estamos aqui para orientar'
    title='Ajuda e Apoio'
    intro='Encontre respostas rápidas sobre a utilização da LUV CONECT e o acompanhamento das suas reservas.'
    updated='7 de Dezembro de 2026'
    sections={[
      { title: 'Como encontro um hotel', paragraphs: ['Introduza a cidade ou província pretendida, seleccione as datas e indique o número de hóspedes. Pode ordenar os resultados por preço ou avaliação e utilizar os filtros para limitar a pesquisa por orçamento, comodidades, localização e pagamento no hotel.'] },
      { title: 'Como faço uma reserva', paragraphs: ['Abra a página do hotel, consulte os quartos e escolha o quarto pretendido. Indique as datas, o número de hóspedes e confirme os dados solicitados. Para reservar, deve iniciar sessão e manter o perfil actualizado, incluindo o número de WhatsApp.'] },
      { title: 'Quando fica confirmada', paragraphs: ['Depois de submeter o pedido, a reserva fica pendente até o hotel analisar e confirmar. Consulte a área “Minhas reservas” para acompanhar o estado. A submissão do pedido, por si só, não garante a disponibilidade final.'] },
      { title: 'Como pago', paragraphs: ['Actualmente, a modalidade disponível é pagar directamente no hotel, segundo as condições comunicadas pelo estabelecimento. A LUV CONECT ainda não disponibiliza pagamento online de reservas.'] },
      { title: 'Como altero ou cancelo', paragraphs: ['Consulte as condições da reserva e contacte directamente o estabelecimento através dos dados apresentados na página do hotel. A possibilidade de alteração ou cancelamento depende das condições aplicáveis à reserva.'] },
      { title: 'Problemas com a conta', paragraphs: ['Na página de autenticação pode recuperar a palavra-passe através da opção “Esqueci a palavra-passe”. Depois de entrar, pode actualizar os dados disponíveis na área de perfil.'] },
      { title: 'Contactar a LUV CONECT', paragraphs: ['Para questões sobre o funcionamento da plataforma, utilize os canais oficiais de contacto divulgados pela LUV CONECT. Para questões sobre uma estadia, pagamento no local ou condições de alojamento, contacte o hotel responsável pela reserva.'] },
    ]}
  />;
}
