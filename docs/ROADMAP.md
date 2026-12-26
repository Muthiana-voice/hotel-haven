# LUV CONECT: decisões do dono e roteiro

Este ficheiro guarda decisões do dono do projeto, para qualquer pessoa ou agente que trabalhe no repositório.
Atualizar sempre que o dono decidir algo novo.

## Regras de trabalho (decididas pelo dono)
- Todas as correções do repositório vão **direto para `main`**, sem pull request. O Render faz o deploy automático.
- `hotels.approved` tem valor por omissão `true` na base real. **Manter.** Quem não é super_admin continua a criar hotéis com `approved = false` (gatilho `protect_hotel_moderation_fields`).
- Os cargos (gestor de hotel, administrador) **nunca** se escolhem no registo. Só o administrador geral atribui.
- Mais de um agente edita este repositório. **Ler sempre a versão mais recente de um ficheiro antes de o editar** (os SHAs mudam) e não refazer o que já está em `main`.

## Fluxo de cargos (decidido)
1. Qualquer pessoa cria conta (e-mail + senha, ou Google). Entra sempre como `cliente`.
2. O administrador geral dá o cargo de gestor de hotel. A pessoa recebe um convite e o cargo é aplicado quando o e-mail está confirmado (`role_invites` + `apply_role_invite`).
3. Cada pessoa, ao entrar, vai para o painel que o seu cargo permite.

## Conta e contacto (decidido em 6 dez 2026, feito na Parte 6A)
- No registo, o hóspede indica **nome, apelido e WhatsApp** (Moçambique, +258; prefixos 82 a 87). Província **não** é pedida.
- A palavra-passe tem de ter 8 ou mais caracteres, com letras e pelo menos um número. Quem entra com Google é levado a `/completar-perfil` para indicar o WhatsApp e **criar uma palavra-passe** (marca `has_password` nos metadados do utilizador).
- Sem WhatsApp no perfil não se reserva: `create_booking` recusa e guarda o número em `bookings.guest_phone`, para o hotel contactar o hóspede.
- Recuperação de palavra-passe: "Esqueci a palavra-passe" em `/auth` (link por e-mail, nova palavra-passe com confirmação). No Supabase (Authentication > URL Configuration) o endereço `https://luvconect.onrender.com/auth` tem de estar na lista de redirecionamentos permitidos.
- Em `/perfil` o utilizador altera nome, WhatsApp e palavra-passe.

## Pagamentos (decidido: ainda não implementado)
- O hóspede escolhe, ao reservar, **pagar no hotel** ou **pagar online**.
- Pagar no hotel: já é o fluxo atual (a reserva fica `pending` até o hotel confirmar).
- Pagar online, com o dinheiro a ir para a conta de cada hotel: depende de escolher um fornecedor de pagamentos em Moçambique e do enquadramento legal. **O dono deixou este ponto para depois (7 dez 2026). Não implementar antes de ele decidir.**

## Painel "Utilizadores" no Administrador geral (feito a 7 dez 2026)
- `/admin/geral` tem o componente `UsersPanel` (`src/components/UsersPanel.tsx`): lista de utilizadores com **pesquisa** (nome, e-mail, WhatsApp), mudança de cargo, e **suspender**, **bloquear** e **reativar** contas.
- Base de dados (`supabase/migrations/20261207065038_account_status_block_suspend.sql`): coluna `profiles.account_status` (`active`, `suspended`, `blocked`); função `set_account_status(p_user, p_status)` (só super_admin; não altera a própria conta nem outro administrador geral; põe ou tira `auth.users.banned_until`); `protect_profile_role` também protege `account_status` e `email`; gatilho `block_inactive_booker_trigger` impede reservas de contas não ativas.
- Na app: `AccountProvider` termina a sessão de contas não ativas, e `/auth` mostra a mensagem certa a quem está bloqueado. Limite conhecido: uma sessão já aberta pode durar até cerca de 1 hora (validade do token) antes de ser terminada pelo Supabase; o `AccountProvider` fecha-a assim que a página carrega ou a conta é lida de novo.

## Estado dos trabalhos (atualizado a 7 dez 2026)
- **Parte 3: feita.** Migrações no repositório, tipos, `AccountProvider`, `as any` removido (incl. `admin.geral` e `admin.hotel`). `tsc`, build e testes passam.
- **Parte 4: quase feita.** Feito: nota na escala 0 a 5 (restrição na base e filtro de nota 4+, 4,5+, 4,8+), coluna `hotels.pay_at_hotel` lida pelo código, formatador único da nota (`formatRating` em `src/lib/format.ts`), morada sem repetições (`joinAddress`), textos sem "pague online", fotos do Unsplash otimizadas (`src/lib/images.ts`), testes em `src/lib/hotel-display.test.ts`.
  - **Falta:** campo "aceita pagamento no hotel" no formulário de `/admin/hotel`.
  - **Falta (à espera do dono):** preencher `province` dos 8 hotéis. Mapeamento proposto: Bilene → Gaza; Maputo → Maputo Cidade; Tofo, Inhambane e Vilankulo → Inhambane.
  - **Falta (decisão do dono):** a mesma foto repete-se em 3 hotéis; pares quase duplicados (Bilene Lago/Lagoon Resort, Tofo Ocean Lodge/Retreat, com cidades "Inhambane" e "Tofo" diferentes).
- **Parte 5: feita**, exceto rotas OSRM com tempo limite e alternativa (`src/lib/route.ts`). Feito: painel de reservas do hotel com WhatsApp e ações de estado (`HotelBookingsPanel`, `src/lib/booking-status.ts`); datas ocupadas no diálogo de reserva e quartos sem vaga assinalados; pesquisa por datas (`get_available_room_ids`, `src/lib/availability.ts`); novo hotel, fotos de quartos removíveis e pré-visualização de hotéis pendentes em `/admin/hotel`; localização só ao carregar em "Perto de si".
- **Parte 6 (infraestrutura): em parte.** Feito: scripts `start` e `typecheck`, verificação automática no GitHub (`.github/workflows/ci.yml`: build, tipos e testes). Falta: `render.yaml` (não criado de propósito: as definições do Render estão no painel e não foram verificadas), versão do Node (`engines`), lockfile (`bun.lock` com README em npm), `nitro` em versão beta, dependências do drizzle sem uso, formatação Prettier dos ficheiros `admin.*.tsx`. O `src/routeTree.gen.ts` do repositório está desatualizado: `vite build` regenera-o e a CI já corre o build antes do `tsc`.
- **Segurança (avisos do Supabase):** proteção contra palavras-passe vazadas está desligada (Authentication > Providers > Email); funções de gatilho executáveis por `anon` (inofensivas, mas a limpar na Parte 6).

## Melhorias de pesquisa e páginas informativas (7 dez 2026)
- Feito: calendário com selecção de mês/ano na pesquisa inicial e no diálogo de reserva; validação de datas completas, reais e em ordem; saída posterior à entrada; limite de 1 a 20 hóspedes e valor predefinido de 2 hóspedes na pesquisa.
- Feito: páginas informativas /termos, /privacidade, /cookies e /ajuda, ligadas no rodapé. Os textos são rascunhos operacionais e devem ser revistos juridicamente e completados com os dados oficiais de contacto e identificação da entidade responsável antes de serem considerados documentos finais.
- Sem alterações à base de dados, aos pagamentos ou aos ficheiros protegidos.
- Verificação: o repositório tem workflow de CI para build, TypeScript, lint e testes, mas não foi devolvida nenhuma execução nem estado de checks para os commits desta sessão. Não declarar build/testes aprovados até existir confirmação.

## Apresentação de resultados e preços por disponibilidade (7 dez 2026)
- Feito: cartões de hotel responsivos, mantendo dois cartões por linha no telemóvel e grelha progressiva em ecrãs maiores; acções de favorito, comparação, mapa e consulta de quartos acessíveis em todos os tamanhos. Nos ecrãs mais estreitos, os controlos secundários usam ícones e a acção principal ocupa toda a largura do cartão.
- Feito: controlo Lista/Mapa integrado na barra de resultados, removendo o botão flutuante que podia competir com a barra de comparação no telemóvel.
- Feito: barra de comparação adaptada a duas linhas em dispositivos estreitos e tabela com deslocamento horizontal quando necessário.
- Feito: a pesquisa carrega o ID dos quartos e cruza os preços com os IDs devolvidos pela verificação de disponibilidade. Com datas seleccionadas, o filtro, a ordenação por preço e o preço inicial dos cartões passam a considerar apenas quartos livres para o período e capacidade escolhidos.
- Feito: testes unitários para a selecção de preços dos quartos disponíveis. Sem alterações à base de dados ou às políticas de pagamento.

## Revisão do percurso quarto → reserva e do Supabase (7 dez 2026)
- Confirmado: o projecto Supabase usado por `src/integrations/supabase/client.ts` é o projecto activo `HOTEL`; as migrações reais incluem as funções e tabelas esperadas. As tabelas públicas `hotels`, `rooms`, `profiles`, `bookings` e `role_invites` têm RLS activo.
- Confirmado: `create_booking` é executada apenas por utilizadores autenticados e, no servidor, valida sessão, WhatsApp, datas, número de hóspedes, estado aprovado/não pausado do hotel, capacidade e sobreposição. Bloqueia a linha do quarto com `FOR UPDATE`, calcula o total com o preço actual da base de dados e cria a reserva como `pending`.
- Confirmado: `get_available_room_ids` devolve apenas IDs de quartos/hotéis aprovados, activos, com capacidade suficiente e sem reservas sobrepostas. O contrato real coincide com os tipos e com a pesquisa da aplicação.
- Feito no diálogo de reserva: consulta recente das datas ocupadas ao abrir (apenas para conta apta a reservar), bloqueio das datas já ocupadas no calendário, bloqueio do envio durante a actualização, opção de tentar novamente em caso de falha e invalidação das consultas de disponibilidade depois da reserva.
- Resolvido em `src/routes/hotel.$id.tsx` (commit `d1e2e24`): o estado de carregamento, actualização e falha é separado da disponibilidade confirmada; os botões de reserva ficam desactivados enquanto não existe confirmação, e a falha apresenta uma opção para repetir a consulta.
- Resolvido no mesmo commit: o preço “A partir de” considera apenas quartos com capacidade suficiente e, quando há datas escolhidas, apenas quartos com disponibilidade confirmada. Se a consulta estiver pendente, falhar ou não houver quartos elegíveis, não é anunciado um preço potencialmente enganador.
- Revisão Supabase (somente leitura): os Advisors não reportaram findings críticos, mas reportaram avisos de permissões em funções `SECURITY DEFINER`, proteção contra palavras-passe comprometidas desligada e optimização de 10 políticas RLS. Também há avisos de políticas permissivas sobrepostas em `bookings` e `rooms`.
- A ACL real de `set_account_status(uuid,text)` ainda permite execução por `anon`, apesar de a migração revogar o acesso a `PUBLIC`; o corpo da função exige administrador geral, pelo que a chamada anónima deve falhar, mas a permissão continua mais ampla do que o necessário. Algumas funções de gatilho também conservam grants directos. Rever e corrigir numa migração própria, sem revogar inadvertidamente as funções auxiliares usadas pelas políticas RLS ou a RPC pública de disponibilidade.
- Não foram feitas alterações à base de dados, permissões, políticas RLS ou configuração de Auth nesta revisão. A verificação CI dos últimos commits ainda não devolveu execuções nem checks.


## Correcção da disponibilidade e do preço na página do hotel (7 dez 2026)
- O dono autorizou a alteração do ficheiro protegido `src/routes/hotel.$id.tsx`.
- Commit: `d1e2e24b170d460a50f4faa7287bdf5b15294caa`.
- A página distingue consulta pendente/em actualização, falha e disponibilidade confirmada. Enquanto não há confirmação, não permite iniciar uma reserva; em caso de falha, apresenta a opção “Tentar novamente”.
- Os preços “A partir de” passam a excluir quartos com capacidade inferior ao número de hóspedes e, quando existem datas, quartos que não foram confirmados como disponíveis. O preço é ocultado quando a consulta ainda não terminou, falha ou não há quartos elegíveis.
- A página foi relida no GitHub após o commit e as alterações foram confirmadas. O GitHub não devolveu execução de workflow nem estados de CI para este commit; build, TypeScript e testes continuam sem verificação nesta sessão.
- Não houve alteração ao Supabase, às políticas RLS, a dados, a pagamentos ou a outros ficheiros protegidos.


## Uniformização dos painéis de administração e gestão de fotografias (7 dez 2026)
- Criado `src/components/AdminPageHeader.tsx`, partilhado pelos painéis de Administração Geral e Gestão de Hotéis, com identidade visual alinhada com a área pública e navegação contextual entre painéis.
- Administração geral: cartões dos hotéis mostram a fotografia principal existente e têm acesso directo a “Editar dados”, abrindo o hotel seleccionado no painel de gestão.
- Utilizadores: pesquisa por nome, e-mail e WhatsApp; filtros por cargo e estado da conta; paginação no servidor em páginas de 25 registos, sem limitar a gestão aos 100 perfis mais recentes.
- Gestão de hotéis: o formulário permite actualizar também `pay_at_hotel`; a fotografia principal tem pré-visualização, carregamento/substituição e remoção; o editor de quartos apresenta miniaturas e mantém carregamento e remoção de várias fotografias.
- Ao mudar de hotel, o formulário de quarto e a fotografia pendente são limpos para evitar guardar dados ou imagens no hotel errado.
- Segurança de eliminação: a Administração Geral verifica se existem reservas antes de eliminar um hotel. Como a chave estrangeira `bookings_hotel_id_fkey` está configurada com eliminação em cascata, hotéis com reservas (incluindo histórico) não podem ser apagados pela interface; devem ser pausados para preservar esse histórico.
- Supabase Storage confirmado: bucket público `hotel-images`, limite de 8 MB, JPEG/PNG/WebP. As políticas actuais permitem ao gestor gerir objectos na sua própria pasta; não foram alteradas. Um super_admin que edite fotografias anteriormente carregadas por outro utilizador pode retirar a referência da base, mas a eliminação física desse objecto depende de uma política Storage adicional.
- As imagens de exemplo discutidas anteriormente não estão presentes como ficheiros no repositório; os cartões apresentam as fotografias reais configuradas em cada hotel. Nenhuma imagem fictícia foi introduzida.
- Não foram feitas alterações a tabelas, dados, políticas RLS, permissões ou configurações do Supabase.
- CI/build/TypeScript/testes desta sequência ainda carecem de confirmação pelo GitHub Actions.

## Continuação da uniformização visual da administração (7 dez 2026)
- Criado `AdminSectionNav`, com atalhos internos para Visão Geral, Hotéis, Gestores/Convites e Utilizadores na Administração Geral; e para Unidade Seleccionada, Dados do Hotel, Quartos/Fotografias e Reservas na Gestão de Hotéis.
- A secção de utilizadores aceita agora um destino de navegação próprio, sem alterar pesquisa, filtros, paginação ou acções de gestão.
- A Administração Geral deixou de descarregar todos os perfis para apresentar a contagem: usa uma consulta de contagem exacta e consulta apenas a conta correspondente quando é enviado um convite. A lista detalhada continua paginada no servidor.
- Os formulários administrativos receberam estados de foco consistentes e um selector de ficheiros alinhado com a identidade visual. O editor de quartos mostra pré-visualizações das fotografias novas antes de guardar.
- Mantidas as funcionalidades existentes e o layout global da área pública. Sem alterações a tabelas, dados, Storage, políticas RLS, Auth, pagamentos ou ficheiros protegidos.
- Os atalhos usam navegação por âncoras e deslocamento horizontal em ecrãs estreitos. A verificação final de CI/build/TypeScript ainda depende de uma execução confirmada do GitHub Actions.

## Resultado da verificação após as melhorias administrativas (7 dez 2026)
- GitHub Actions (execuções 64 a 66 e 68): instalação de dependências e build de produção concluídos com sucesso; a etapa `tsc --noEmit` falhou.
- A falha contém os mesmos diagnósticos que já apareciam na execução 53, anterior a estas alterações: `BookingDialog.tsx`, `FiltersSheet.tsx`, `SearchBar.tsx`, `availability.ts`, `hotel.$id.tsx` e `index.tsx`. Nenhum dos ficheiros alterados nesta continuação surge na lista de erros.
- Confirma-se, por isso, que a falha de TypeScript é preexistente e não foi introduzida pela uniformização visual. Lint e testes não foram executados pela pipeline, porque o passo de TypeScript terminou com erro.
- Não foram modificados os ficheiros com esses diagnósticos, por estarem fora do âmbito desta tarefa; em particular, não houve nova alteração ao ficheiro protegido `src/routes/hotel.$id.tsx`.

## Reestruturação visual transversal do site (7 dez 2026)
- A reestruturação passa a abranger toda a experiência, e não apenas os painéis administrativos: navegação global, página inicial, descoberta de destinos, resultados, mapa, página do hotel, autenticação, conclusão de perfil, perfil, reservas, páginas informativas e painéis de gestão.
- A navegação desktop foi reorganizada numa barra superior única, com Explorar, Mapa, Comparar, Reservas e acesso ao painel conforme o cargo. A navegação inferior móvel foi mantida e refinada; foi removida a barra lateral como estrutura principal da aplicação.
- A página inicial recebeu uma nova hierarquia de apresentação e uma composição de fotografias reais dos hotéis, com adaptação a telemóvel e ecrã grande. Os cartões de hotéis continuam numa grelha de duas colunas em telemóveis.
- Destinos, cartões, mapa, detalhe do hotel e cartões de quartos foram alinhados com os mesmos cantos, espaçamentos, sombras e cores. O mapa passou a ter cabeçalho e contentor próprios.
- As páginas de entrada/registo e conclusão do perfil foram alinhadas com a identidade geral. Perfil, reservas e informação/ajuda receberam cabeçalhos e cartões coerentes.
- Os painéis administrativos passaram a usar a mesma largura global e o mesmo enquadramento de navegação da aplicação.
- A fotografia da página inicial continua a vir das fotografias existentes nos registos de hotéis; não foram criadas fotografias fictícias nem substituídas imagens da base de dados.
- Mantidas as regras e funções de pesquisa, disponibilidade, cálculo de preços, criação/gestão de reservas, permissões e autenticação. A mudança na página de detalhe do hotel foi apenas de apresentação; a lógica de disponibilidade e reserva foi preservada.
- Sem alterações a tabelas, registos, Storage, políticas RLS, Auth, fornecedores de pagamento, liquidações ou configuração do Render. O preset de build do Render permanece `node-server`.
- Acessibilidade: estados de foco dos formulários administrativos e respeito por `prefers-reduced-motion`; navegação por âncoras com scroll suave.

## Verificação CI da reestruturação transversal (7 dez 2026)
- GitHub Actions execução 92, associada ao commit `03ee813`: instalação de dependências e build de produção passaram; `tsc --noEmit` voltou a falhar com o conjunto de diagnósticos conhecido em `BookingDialog.tsx`, `FiltersSheet.tsx`, `SearchBar.tsx`, `availability.ts`, `hotel.$id.tsx` e `index.tsx`.
- A lista coincide com a falha já presente na execução 53, anterior à reestruturação. Não há diagnósticos dos componentes novos de navegação, footer, cards, perfil ou páginas informativas.
- Lint e testes foram ignorados pela pipeline após a falha de TypeScript. Não declarar esses passos aprovados.
- A última alteração de breakpoint da navegação superior permite que esta apareça em tablets, no mesmo intervalo em que a barra inferior móvel deixa de ser apresentada.

## Correcção da localização no mapa e pesquisa directa por preço (7 dez 2026)
- A obtenção da localização passou a pedir uma leitura nova ao dispositivo: alta precisão, sem reutilizar coordenadas em cache (`maximumAge: 0`) e tempo limite de 30 segundos. As mensagens distinguem permissão bloqueada, localização indisponível e tempo excedido.
- O mapa público tem agora um controlo explícito **“A minha localização”**. Depois da autorização do navegador, centra o mapa na posição recebida e mostra o ponto do utilizador e, quando o dispositivo disponibiliza o valor, o círculo da margem de precisão em metros. A interface avisa quando a margem reportada é fraca ou não está disponível; não inventa precisão.
- O mapa ganhou escala métrica, maior área útil e melhor resposta a gestos de toque. Foram removidas regras CSS que podiam entregar o arrasto vertical ao navegador e impedir o Leaflet de mover correctamente o mapa.
- A página inicial usa a mesma leitura GPS e transmite a margem de precisão para a visualização do mapa; a filtragem “Perto de si” e a ordenação por distância mantêm-se.
- A pesquisa principal passou a incluir **Preço máximo por noite**, com controlos `−` e `+`, passos de 500 MZN, estado inicial “Sem limite” e tecto de 100.000 MZN. O primeiro aumento define 5.000 MZN; os aumentos seguintes são de 500 MZN. O valor viaja no parâmetro `maxPrice` e filtra realmente os hotéis/quartos apresentados.
- As pesquisas recentes guardam também o limite de preço. O filtro avançado deixou de apresentar intervalos predefinidos; mantém apenas os campos de preço mínimo e máximo.
- No editor de localização do hotel, foi acrescentado **“Usar GPS deste local”**. A posição é actualizada no formulário, com indicação da precisão comunicada pelo dispositivo, e só é persistida quando o gestor carrega em “Guardar hotel”.
- Revisão de leitura aos dados actuais de `hotels.latitude` e `hotels.longitude`: há coordenadas arredondadas/ aproximadas nas fichas existentes. Não foram alteradas coordenadas na base de dados; os gestores podem corrigir cada ponto no editor com GPS no próprio estabelecimento ou arrastando o marcador.
- A posição do utilizador não é persistida na base de dados. Ao pedir uma rota, as coordenadas são transmitidas ao serviço externo de rotas; ao abrir direcções, podem ser incluídas no URL do Google Maps. Sem alterações a tabelas, políticas, Storage, Auth ou pagamentos.
- CI: a execução 113 concluiu instalação e build com sucesso. `tsc --noEmit` continua a reportar apenas um diagnóstico anterior em `src/routes/hotel.$id.tsx(151,54)`, ficheiro protegido e fora do âmbito desta alteração. Lint e testes foram ignorados pela pipeline após essa falha.

## Resultado final da CI após GPS, mapa e pesquisa por preço (7 dez 2026)
- Execução GitHub Actions #119, commit `e335e9d`: instalação, build de produção e `tsc --noEmit` passaram.
- O lint falhou com 2.802 erros e 12 avisos, reportados em 77 ficheiros de `src/`; os diagnósticos são predominantemente regras `prettier/prettier` de formatação, espalhadas por componentes, rotas, utilitários e integrações existentes.
- Por causa da falha do lint, a etapa de testes foi ignorada. Não declarar os testes aprovados.
- A falha não está limitada aos ficheiros do mapa/pesquisa; é necessário tratar a normalização Prettier do repositório como trabalho de manutenção separado, sem alterar a lógica funcional.

## Verificação final após os últimos ajustes de React Hooks (7 dez 2026)
- GitHub Actions execução #123, commit `ebe4bf7`: instalação, build e `tsc --noEmit` passaram.
- O lint continua a falhar com 2.802 erros de Prettier e 10 avisos, reportados em 77 ficheiros do repositório. Os avisos de dependências React introduzidos nos dois componentes GPS/pesquisa foram eliminados; os avisos remanescentes são maioritariamente regras Fast Refresh e um hook pré-existente no painel de administração.
- Os testes foram ignorados porque o lint falhou. A normalização da formatação de todo o repositório permanece como trabalho separado.

## Verificação da pesquisa por preço com incremento uniforme (7 dez 2026)
- GitHub Actions execução #125, commit `a09a575`: instalação, build e TypeScript passaram.
- O incremento do preço foi uniformizado: cada toque em `+` ou `−` altera o limite em 500 MZN; o estado inicial é “Sem limite”.
- O lint continua a falhar com 2.802 erros e 10 avisos em 77 ficheiros, sobretudo Prettier. Os testes são ignorados depois do lint; não declarar testes aprovados.

## Redesenho do percurso de quartos e reservas (18 dez 2026)
- A página de quartos em `/hotel/:id` passou a apresentar cartões responsivos em grelha, com fotografias, capacidade, comodidades, preço por noite e total estimado quando as datas estão seleccionadas.
- A secção inclui informação de confiança, estados reais de disponibilidade e aviso de que o pedido depende da confirmação do hotel. Não são inventadas quantidades de quartos restantes nem descontos.
- O diálogo de reserva foi reorganizado em três etapas: Estadia, Hóspede e Revisão. A última etapa apresenta o resumo antes de enviar o pedido.
- Mantida a RPC `create_booking`, a verificação de datas ocupadas, validação de capacidade, WhatsApp do perfil, cálculo autoritativo do total no servidor, estados de reserva e invalidação das consultas.
- Alterações limitadas a `src/routes/hotel.$id.tsx` e `src/components/BookingDialog.tsx`; sem alterações ao esquema Supabase, Auth, RLS, pagamentos, painéis administrativos ou ficheiros gerados.
- Commits: `0d775223` (fluxo em três etapas) e `3ad82c29` (cartões e apresentação dos quartos).
- Aguardando confirmação do GitHub Actions para build, TypeScript e testes; não declarar validação concluída até os checks terminarem.

## Evolução visual global inspirada em plataformas de hotelaria (18 dez 2026)
- Criado um sistema visual transversal com paleta oceano/areia/coral, superfícies mais limpas, hierarquia tipográfica, estados de foco, sombras e bordas coerentes.
- Aplicado à estrutura global, navegação desktop, rodapé, navegação móvel, página inicial, bloco de pesquisa, secção de resultados e cartões de hotéis.
- A pesquisa recebeu maior destaque e uma superfície própria; os cartões de hotel receberam acabamento consistente e melhor separação entre fotografia, localização, comodidades e acções.
- Referências funcionais consideradas: clareza de pesquisa e resultados do Booking.com, comparação do trivago, apresentação de alojamentos do Hotels.com e simplicidade móvel do Airbnb. Sem reproduzir marca, conteúdo ou layout proprietário.
- Mantidas as funções de pesquisa, filtros, comparação, favoritos, mapa, disponibilidade e reservas. Sem alterações ao esquema/dados Supabase, Auth, RLS, pagamentos, Storage ou configuração Render.
- Ficheiros alterados nesta fase: `src/styles.css`, `src/routes/__root.tsx`, `src/routes/index.tsx`, `src/components/SiteHeader.tsx`, `src/components/SiteFooter.tsx`, `src/components/HotelCard.tsx`, `src/components/BottomNav.tsx`.
- Commits: `309fb27c`, `1b2e27ff`, `853cdcde`, `6d9f209a`, `8f4044e9`, `0142594f`, `01ad0a3c`, `a8d6ebc1`.
- CI da fase: execução ainda pendente; não declarar build, TypeScript, lint ou testes aprovados até o GitHub Actions terminar.

## Continuação da identidade visual das páginas internas (18 dez 2026)
- Aplicado o sistema visual comum às páginas de mapa, reservas, perfil, completar perfil, autenticação e páginas informativas.
- Cabeçalhos de páginas internas receberam superfícies claras com gradientes discretos; formulários ganharam campos, foco e botões consistentes; autenticação passou a usar o gradiente oceano da marca.
- Mantida a lógica funcional das rotas e dos formulários. Sem alterações a dados, Auth, RLS, pagamentos, Storage ou integrações.
- Ficheiros: `src/styles.css`, `src/routes/mapa.tsx`, `src/routes/reservas.tsx`, `src/routes/perfil.tsx`, `src/routes/auth.tsx`, `src/routes/completar-perfil.tsx`, `src/components/InfoPage.tsx`.
- Commits: `04285887`, `7acfd381`, `b69dd241`, `1dd25466`, `91589ff5`, `997a904b`, `825ba32d`.
- CI #221 está em execução. A compilação, TypeScript e testes ainda não estão confirmados.

## Separação de navegação por perfil administrativo (18 dez 2026)
- A moldura global agora consulta o cargo carregado em `AccountProvider` antes de apresentar a navegação, evitando mostrar menus de cliente durante o carregamento.
- `super_admin` é encaminhado para `/admin/geral`; `hotel_admin` é encaminhado para `/admin/hotel`. Acesso a outras áreas administrativas redirecciona para o painel correspondente ao cargo.
- Contas administrativas recebem cabeçalho e menu lateral próprios, com acesso ao respectivo painel e opção de terminar sessão. Não recebem menu de pesquisa pública, mapa, comparar, reservas de hóspede, perfil de cliente, barra inferior, rodapé comercial ou CompareBar.
- Clientes mantêm a navegação pública existente.
- Ficheiros: `src/routes/__root.tsx`, `src/components/SiteHeader.tsx`, `src/components/SideMenu.tsx`.
- Commits: `dc0c1cc1`, `3700128c`, `c7b9253b`; ajustes finais `pendentes`.
- Segurança de dados continua dependente das verificações de rota existentes e, sobretudo, das políticas RLS no Supabase. Esta alteração é de apresentação/navegação, não substitui autorização no servidor.
- CI #229 ainda em execução; não declarar build/testes aprovados até terminar.


## Reserva em nome de outra pessoa e dados completos do hóspede (18 dez 2026)
- Supabase: `bookings` guarda `booking_for_other`, `guest_first_name`, `guest_last_name` e `guest_whatsapp`; mantém `guest_name`, `guest_email` e `guest_phone`. A função `create_booking_for_guest` valida os dados, datas, capacidade e disponibilidade, preservando `user_id` como titular da conta que efectuou a reserva.
- A função só permite execução a `authenticated` e `service_role`; a verificação sem sessão foi recusada com `42501`, sem criar reserva.
- O diálogo apresenta “Para mim” e “Para outra pessoa”, recolhe nome, apelido, e-mail, contacto e WhatsApp e envia os campos à função do Supabase.
- O gestor do hotel recebe os dados do hóspede no painel; os triggers existentes criam notificações para o hotel na criação e para o titular da conta quando o estado muda.
- A página “Minhas reservas” passa a mostrar os dados do hóspede e a indicar quando a reserva foi feita para outra pessoa.
- O campo do número de hóspedes selecciona o valor ao receber foco e mantém o valor como texto durante a edição, permitindo apagar e voltar a escrever; a validação exige inteiro entre 1 e a capacidade do quarto.
- Commits: `29d82752` (diálogo de reserva) e `9fc0f1b9` (detalhes em Minhas reservas).
- Verificação: estrutura da tabela, assinatura da função, permissões e triggers consultados no Supabase. O teste sem sessão foi bloqueado como esperado. Não foi possível testar uma reserva real com sessão autenticada. O GitHub ainda não apresentou execução de CI para o commit final; build e TypeScript permanecem por confirmar.


## Centro de notificações para clientes e hotéis (19 dez 2026)
- Criada a página autenticada `/notificacoes`, disponível a clientes, gestores de hotel e administradores gerais.
- A lista lê as notificações do utilizador autenticado por ordem decrescente, em blocos de 50, com carregamento adicional, esqueleto, estado vazio, erro e nova tentativa.
- Os cartões mostram ícone e cor por tipo conhecido, ícone genérico para tipos futuros, título, mensagem, tempo relativo, data em DD/MM/AAAA e destaque visual para itens por ler.
- Abrir um cartão actualiza exclusivamente `read_at` e encaminha para a reserva associada, quando existe. Foram acrescentados destinos por ID aos cartões de reserva do cliente e ao painel de reservas do hotel.
- A acção “Marcar todas como lidas” chama a RPC existente `mark_all_notifications_read`; não foram criadas nem alteradas tabelas, funções, políticas RLS ou configurações de Auth.
- A navegação inclui sino e contador de não lidas (máximo visual “9+”), com actualização por Realtime; a página recebe INSERT em tempo real e apresenta aviso discreto.
- Não foi incluído botão de push, conforme decisão: o envio e a gravação de subscrições push ficam para uma fase posterior.
- Ficheiros: `src/routes/notificacoes.tsx`, `src/components/NotificationsLink.tsx`, `src/components/SiteHeader.tsx`, `src/components/BottomNav.tsx`, `src/components/SideMenu.tsx`, `src/components/HotelBookingsPanel.tsx`, `src/routes/reservas.tsx`.
- Commits principais: `3f70337d`, `8bfbfd11`, `76200f9b`, `2b64fbdc`, `d8104447`, `a0769377`, `3e4f899d`, `a148423e`, `96cb6d08`, `44ec395f`, `aba2f0f0`, `0fe2ed60`, `53fa72f5`, `54709f03`, `6d2004a6`, `d8fae8f2`.
- Verificação CI: ainda sem execução devolvida para os commits desta implementação. Não declarar build, TypeScript, lint ou testes aprovados até os checks terminarem.


## Disponibilidade por quarto e reservas presenciais (21 dez 2026)
- A disponibilidade pública é calculada individualmente por quarto, nunca por um limite geral do hotel.
- As reservas online continuam associadas ao quarto e ao intervalo de datas.
- O gestor pode registar uma reserva feita directamente no hotel ou um bloqueio por manutenção/outro motivo, escolhendo quarto, entrada, saída e observações.
- Os bloqueios são privados para o gestor do hotel e administrador geral; a interface pública recebe apenas os intervalos indisponíveis, sem dados pessoais do hóspede.
- A criação de bloqueios e reservas online bloqueia a mesma linha do quarto e verifica conflitos no servidor, evitando sobreposição entre reservas presenciais e online.
- Os antigos campos `hotels.availability_until` e `rooms.availability_until` ficam sem efeito; não são usados para determinar disponibilidade.


## Gestão do hotel e histórico de reservas (21 dez 2026)
- O painel do gestor deve servir também para a operação do estabelecimento, não apenas para responder a reservas: manter dados da unidade, fotografias, quartos, preços, capacidade, comodidades e bloqueios de disponibilidade por quarto.
- A área de reservas foi dividida em **Reservas actuais** (pedidos pendentes e confirmados, com acções de gestão) e **Histórico de reservas** (estadias concluídas, cancelamentos, recusas e indisponibilidades, em consulta).
- O histórico não deve permitir reabrir ou alterar automaticamente estados encerrados; acções futuras de reabertura exigem regra de negócio explícita.
- Os cartões de reserva apresentam referência, estado, datas, noites, hóspedes, valor, contactos e pedidos especiais, com acesso rápido a WhatsApp/e-mail.
- Os dois separadores usam a mesma fonte de dados de reservas do hotel; não duplicam registos nem criam uma segunda tabela de histórico.


## Calendário operacional e ocupação por quarto (21 dez 2026)
- Adicionado ao painel do hotel um calendário mensal de ocupação, com uma linha por quarto e um estado diário derivado das reservas e dos bloqueios já existentes.
- Estados visuais: livre, pedido pendente, reserva online confirmada, reserva presencial, manutenção e outro bloqueio.
- O painel apresenta contagens do dia actual e listas de entradas/saídas previstas com base em reservas confirmadas.
- O calendário é de consulta e não cria uma segunda fonte de disponibilidade; as regras de conflito continuam centralizadas nas funções existentes do Supabase.
- O registo formal de check-in/check-out, limpeza, manutenção com ordens de serviço e relatórios financeiros ficam para fases próprias, com modelo de dados e permissões definidos antes de implementar.


## Check-in e check-out (21 dez 2026)
- O painel de reservas permite registar a chegada efectiva do hóspede a partir da data de entrada confirmada.
- O registo guarda data/hora e utilizador responsável, com uma operação protegida por função SQL e autorização do gestor do hotel ou super administrador.
- O check-out exige check-in prévio, guarda data/hora e responsável e conclui a reserva para o histórico.
- O histórico apresenta os registos de entrada e saída; reservas sem check-in não podem ser concluídas por esta operação.
- O sistema ainda não altera automaticamente o estado de limpeza do quarto; essa integração fica para o módulo de housekeeping.


## Mapa imersivo de descoberta de hotéis (26 dez 2026)
- A página `/mapa` passa a usar um mapa imersivo, sem cabeçalho editorial ou contentor de mapa tradicional, adaptado à área útil entre a navegação global e a barra inferior móvel.
- Os marcadores individuais usam as fotografias reais de `hotels.image_url`, em círculos com contorno branco, sombra e destaque do hotel seleccionado. Os hotéis com coordenadas válidas são apresentados individualmente, sem agrupamento que esconda as fotografias.
- Ao seleccionar um marcador, surge um cartão flutuante com fotografia, nome, cidade, morada, classificação e preço por noite. O cartão abre o perfil correspondente.
- O mapa mantém zoom, arrasto e localização actual do dispositivo, com controlos visuais próprios.
- As direcções deixaram de ser calculadas ou desenhadas dentro da LUV CONECT. No perfil do hotel, «Como chegar» abre o Google Maps com as coordenadas ou morada registadas.
- Não foram alteradas tabelas, dados, políticas RLS, autenticação, reservas, notificações ou pagamentos.
- A verificação automática de CI foi iniciada após os commits; o resultado deve ser confirmado antes de declarar build e testes aprovados.


## Correcção RLS — descoberta pública do mapa (26 dez 2026)
- Corrigido no projecto Supabase de produção o erro `permission denied for function is_super_admin` na leitura pública de hotéis e quartos.
- Separadas as políticas de leitura: `anon` consulta apenas hotéis aprovados e não suspensos e os respectivos quartos; `authenticated` mantém a visibilidade dos hotéis públicos, dos hotéis próprios e dos hotéis permitidos ao super administrador.
- A função `is_super_admin()` não foi exposta ao papel anónimo nem foram removidas/desactivadas políticas RLS.
- Verificação em produção com `SET LOCAL ROLE anon`: 68 hotéis visíveis, zero hotéis fora das condições de aprovação/actividade e 266 quartos visíveis.
- Migração aplicada e versionada em `supabase/migrations/20261226072107_split_public_and_authenticated_hotel_read_policies.sql`.
