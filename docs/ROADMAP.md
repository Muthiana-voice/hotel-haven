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
