# Confirmação do WhatsApp por código

Estado: **base de dados e função prontas; o envio real só funciona depois de configurar o WhatsApp da Meta** (ver "Configurar o envio").

## Como funciona

1. A pessoa guarda o número no perfil (`profiles.phone`, formato `+258XXXXXXXXX`).
2. A interface chama `requestWhatsappCode()` → a função `send-whatsapp-code` gera um código de 6 dígitos, guarda **só um resumo** e envia o código por WhatsApp. O código nunca volta ao navegador.
3. A pessoa escreve o código; a interface chama `verifyWhatsappCode(codigo)` → a base de dados confirma e preenche `profiles.phone_verified_at`.
4. Se o número for alterado, `phone_verified_at` volta a `null` e é preciso confirmar de novo.

## Regras (todas aplicadas na base de dados)

| Regra | Valor |
|---|---|
| Validade do código | 10 minutos |
| Tentativas por código | 5 (à 5.ª errada o código fica inutilizado) |
| Intervalo entre pedidos | 60 segundos (um envio falhado não conta) |
| Pedidos por conta | 5 por hora |
| Pedidos por número | 3 por hora e 8 por dia |
| Quem pode marcar o número como confirmado | só a função `verify_phone_code` (ou o administrador geral) |
| Quem lê a tabela `phone_verifications` | ninguém (sem acesso directo) |

O código é enviado para o número **que está no perfil**, nunca para um número indicado no pedido.

## Contrato para a interface (`src/lib/whatsapp-verification.ts`)

- `requestWhatsappCode()` devolve `{ ok: true, expiresIn, resendIn, phoneMasked }` ou `{ ok: false, error, message, retryAfter? }`.
  Erros: `unauthorized`, `not_configured`, `no_phone`, `account_inactive`, `already_verified`, `cooldown`, `too_many`, `send_failed`, `server_error`, `network`.
- `verifyWhatsappCode(codigo)` devolve `{ status, message, attemptsLeft? }`.
  Estados: `verified`, `wrong_code`, `expired`, `too_many_attempts`, `no_active_code`, `invalid_format`, `already_verified`, `error`.
- `cleanCode(texto)` deixa só os 6 números; `RESEND_SECONDS` (60) e `EXPIRES_MINUTES` (10) servem para o contador.
- As mensagens em português já estão em `SEND_ERROR_MESSAGE` e `VERIFY_MESSAGE`.
- Para saber se o número está confirmado, ler `profiles.phone_verified_at` (não é `null` quando confirmado). O hook de conta ainda não o carrega.
- Nota: os tipos gerados (`types.ts`) ainda não incluem `verify_phone_code` nem `phone_verified_at`; `verifyWhatsappCode` já funciona sem eles. Regenerar os tipos quando convier.

## Configurar o envio (WhatsApp Cloud API da Meta)

1. Conta Meta Business verificada e uma aplicação com o produto **WhatsApp**; anotar o **ID do número de telefone** e criar um **token de acesso permanente**.
2. Criar um modelo de mensagem da categoria **Autenticação** em português (por exemplo `luvconect_codigo`). A Meta aprova-o antes de ser usado.
3. No Supabase → Edge Functions → Secrets, definir:
   - `WHATSAPP_ACCESS_TOKEN` (obrigatório)
   - `WHATSAPP_PHONE_NUMBER_ID` (obrigatório, só números)
   - `WHATSAPP_TEMPLATE_NAME` (obrigatório, por exemplo `luvconect_codigo`)
   - `WHATSAPP_TEMPLATE_LANGUAGE` (opcional, por omissão `pt_PT`)
   - `WHATSAPP_TEMPLATE_HAS_BUTTON` (opcional, por omissão `true`; usar `false` se o modelo não tiver o botão "copiar código")
   - `WHATSAPP_GRAPH_VERSION` (opcional, por omissão `v21.0`)

Enquanto os três segredos obrigatórios não existirem, a função responde `not_configured` e **não gera nenhum código nem gasta limites**.

As mensagens de autenticação da Meta têm custo por mensagem.

## O que não está feito de propósito

- Não é obrigatório ter o WhatsApp confirmado para reservar. Se for essa a vontade, é uma regra a acrescentar depois (na reserva e/ou no painel do hotel).
- A interface (ecrã de pedir e introduzir o código) fica para outro agente.
