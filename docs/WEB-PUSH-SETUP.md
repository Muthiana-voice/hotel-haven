# Configuração de Web Push — LUV CONECT

O envio de notificações push usa VAPID e uma chave interna para autenticar o pedido feito pelo trigger do PostgreSQL.

## 1. Gerar as chaves VAPID

Num terminal de confiança, executar:

```bash
npx web-push generate-vapid-keys
```

Guardar a chave pública e a chave privada. **Nunca colocar a chave privada no GitHub nem no frontend.**

## 2. Supabase — Edge Function Secrets

No projecto Supabase `junhilxlstoqmksyxqhl`, abrir **Edge Functions → Secrets** e definir:

- `VAPID_PUBLIC_KEY`: chave pública VAPID gerada.
- `VAPID_PRIVATE_KEY`: chave privada VAPID gerada.
- `VAPID_SUBJECT`: `https://luvconect.onrender.com`.
- `PUSH_DISPATCH_SECRET`: um segredo aleatório forte, com pelo menos 32 bytes.

## 3. Supabase — Vault

Guardar o mesmo valor de `PUSH_DISPATCH_SECRET` no Vault, com o nome exacto `push_dispatch_secret`.

No SQL Editor, executar uma única vez, substituindo o marcador pelo mesmo segredo configurado na Edge Function:

```sql
select vault.create_secret(
  'SUBSTITUIR_PELO_MESMO_PUSH_DISPATCH_SECRET',
  'push_dispatch_secret',
  'Autenticação interna do dispatch de Web Push'
);
```

O trigger lê o segredo do Vault e envia-o no cabeçalho `x-push-dispatch-secret`. A Edge Function valida o cabeçalho antes de consultar ou enviar notificações.

## 4. Render — variável pública do frontend

No serviço `luvconect`, definir:

- `VITE_VAPID_PUBLIC_KEY`: a mesma chave pública VAPID.

Esta variável é pública e é usada pelo navegador para criar a subscrição. Não colocar a chave privada no Render como variável `VITE_*`.

## 5. Teste de ponta a ponta

1. Abrir o LUV CONECT num navegador compatível e iniciar sessão.
2. Em **Notificações**, activar os avisos neste dispositivo e aceitar a permissão.
3. Confirmar que foi criada uma linha em `public.push_subscriptions`.
4. Criar uma reserva de teste ou alterar o estado de uma reserva para gerar uma notificação.
5. Confirmar a linha correspondente em `public.push_delivery_state` com `sent_at` preenchido.
6. Repetir com o navegador fechado e, depois, com o telemóvel sem ligação temporariamente.

Se a subscrição for criada quando já existem notificações não enviadas dos últimos 30 dias, o trigger tenta entregá-las também.

## Notas

- As notificações dentro da aplicação continuam disponíveis mesmo sem Web Push.
- A função remove subscrições expiradas (HTTP 404/410) e repete falhas transitórias até três vezes por dispositivo.
- Os estados de entrega e os erros ficam na tabela `push_delivery_state`, que não é acessível a utilizadores anónimos ou autenticados comuns.
- iPhone/iPad requer iOS/iPadOS 16.4 ou superior, aplicação adicionada ao ecrã principal e permissão concedida.
