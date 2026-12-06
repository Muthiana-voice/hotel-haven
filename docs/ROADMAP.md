# LUV CONECT: decisões do dono e roteiro

Este ficheiro guarda decisões do dono do projeto, para qualquer pessoa ou agente que trabalhe no repositório.
Atualizar sempre que o dono decidir algo novo.

## Regras de trabalho (decididas pelo dono)
- Todas as correções do repositório vão **direto para `main`**, sem pull request. O Render faz o deploy automático.
- `hotels.approved` tem valor por omissão `true` na base real. **Manter.** Quem não é super_admin continua a criar hotéis com `approved = false` (gatilho `protect_hotel_moderation_fields`).
- Os cargos (gestor de hotel, administrador) **nunca** se escolhem no registo. Só o administrador geral atribui.

## Fluxo de cargos (decidido)
1. Qualquer pessoa cria conta (e-mail + senha, ou Google). Entra sempre como `cliente`.
2. O administrador geral dá o cargo de gestor de hotel. A pessoa recebe um convite e o cargo é aplicado quando o e-mail está confirmado (`role_invites` + `apply_role_invite`).
3. Cada pessoa, ao entrar, vai para o painel que o seu cargo permite.

## A fazer: painel "Utilizadores" no Administrador geral (/admin/geral)
Pedido do dono, **ainda não implementado**:
- Lista de todos os utilizadores existentes, com **pesquisa** (nome e e-mail).
- Em cada utilizador, ações:
  - **Tornar gestor de hotel** (ADM) ou **remover** o cargo;
  - **Bloquear** e **suspender** a conta (e desbloquear).
- O que falta na base para isto: estado da conta (ativo, suspenso, bloqueado) em `profiles` ou equivalente, e uma regra que impeça utilizadores bloqueados de entrar ou reservar.
- Só o super_admin pode usar estas ações (RLS e gatilhos, como em `protect_profile_role`).

## Pendente (Partes 3 a 5 do plano técnico)
- Parte 3: ainda falta tirar `as any` de `admin.geral.tsx`, `admin.hotel.tsx` e rever `perfil.tsx`. Correr `tsc`, lint, testes e build.
- Parte 4: filtro de nota (escala 0 a 5), província, "pagar no hotel" real, formato de notas e moradas, textos sem "pague online", imagens.
- Parte 5: disponibilidade por datas, painel de reservas do hotel, gestão de fotos, localização só por ação, rotas OSRM.
- Parte 6 (infraestrutura): script `start`, `render.yaml`, CI, Node, lockfile.
