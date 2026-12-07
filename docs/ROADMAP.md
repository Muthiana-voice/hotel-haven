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
- Pagar online, com o dinheiro a ir para a conta de cada hotel: depende de escolher um fornecedor de pagamentos em Moçambique e do enquadramento legal. **Não implementar antes de o dono decidir** (ver conversa de 6 dez 2026).

## A fazer: painel "Utilizadores" no Administrador geral (/admin/geral)
Pedido do dono, **ainda não implementado**:
- Lista de todos os utilizadores existentes, com **pesquisa** (nome e e-mail).
- Em cada utilizador, ações:
  - **Tornar gestor de hotel** (ADM) ou **remover** o cargo;
  - **Bloquear** e **suspender** a conta (e desbloquear).
- O que falta na base para isto: estado da conta (ativo, suspenso, bloqueado) em `profiles` ou equivalente, e uma regra que impeça utilizadores bloqueados de entrar ou reservar.
- Só o super_admin pode usar estas ações (RLS e gatilhos, como em `protect_profile_role`).

## Estado dos trabalhos (atualizado a 7 dez 2026)
- **Parte 3: feita.** Migrações no repositório, tipos, `AccountProvider`, `as any` removido (incl. `admin.geral` e `admin.hotel`). Falta correr `tsc`, lint e build num computador com o repositório (os agentes não têm rede).
- **Parte 4: quase feita.** Feito: nota na escala 0 a 5 (restrição na base e filtro), coluna `hotels.pay_at_hotel` lida pelo código, formatador único da nota (`formatRating` em `src/lib/format.ts`), morada sem repetições (`joinAddress`), textos sem "pague online", fotos do Unsplash otimizadas (`src/lib/images.ts`), testes em `src/lib/hotel-display.test.ts`.
  - **Falta:** campo "aceita pagamento no hotel" no formulário de `/admin/hotel`.
  - **Falta (à espera do dono):** preencher `province` dos 8 hotéis. Mapeamento proposto: Bilene → Gaza; Maputo → Maputo Cidade; Tofo, Inhambane e Vilankulo → Inhambane.
  - **Falta (decisão do dono):** a mesma foto repete-se em 3 hotéis; pares quase duplicados (Bilene Lago/Lagoon Resort, Tofo Ocean Lodge/Retreat, com cidades "Inhambane" e "Tofo" diferentes).
- **Parte 5:** feitos (por outro agente) disponibilidade por datas, painel de reservas do hotel com WhatsApp, gestão de fotos e pré-visualização de hotéis pendentes, localização só por ação. Falta: rotas OSRM com tempo limite e alternativa.
- **Parte 6 (infraestrutura):** script `start`, `render.yaml`, CI, Node, lockfile. `src/routeTree.gen.ts` está desatualizado no repositório (o build do Render regenera-o); `tsc` só fica limpo depois de `vite build`.
- **Segurança (avisos do Supabase):** proteção contra palavras-passe vazadas está desligada (Authentication > Providers > Email); funções de gatilho executáveis por `anon` (inofensivas, mas a limpar na Parte 6).
