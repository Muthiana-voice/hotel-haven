# Confirmação do WhatsApp por código

A interface inicia a confirmação através de `start_whatsapp_verification` e encaminha a pessoa para o WhatsApp. Não existe campo para introduzir o código nem envio de mensagem pelo site.

## Fluxo da interface

1. A pessoa guarda o número no perfil (`profiles.phone`).
2. Ao seleccionar «Confirmar WhatsApp», a interface chama `supabase.rpc('start_whatsapp_verification')`.
3. Com `status: ok`, a função devolve o código e o número WhatsApp da empresa (`business_number`). A interface apresenta «Abrir WhatsApp» com uma mensagem pré-preenchida e mostra também o número e o código como alternativa manual.
4. A interface consulta `profiles.phone_verified_at` a cada 3 segundos, durante até 15 minutos (`expires_in: 900`). Quando o campo deixa de ser nulo, apresenta a confirmação.
5. Se o prazo terminar, a pessoa pode gerar um novo código.

O código é mantido apenas no estado em memória do componente, apresentado ao utilizador que iniciou o pedido e nunca guardado em `localStorage` nem escrito em registos.

## Estados tratados

| Estado | Mensagem / comportamento |
|---|---|
| `ok` | Mostrar ligação para abrir WhatsApp, número e código; iniciar consulta de confirmação |
| `not_configured` | Confirmação indisponível de momento |
| `no_phone` | Pedir que adicione e guarde o número no perfil |
| `account_inactive` | Informar que a conta não pode confirmar neste momento |
| `already_verified` | Informar que o WhatsApp já está confirmado e actualizar a conta |
| `cooldown` | Esperar os segundos devolvidos em `retry_after` |
| `too_many` | Demasiadas tentativas, tenta mais tarde |

## Segurança

- O código só é apresentado na sessão do próprio utilizador que iniciou o pedido.
- O código não é guardado em armazenamento persistente do navegador nem registado em logs.
- A confirmação efectiva é determinada exclusivamente por `profiles.phone_verified_at`, não pelo clique na ligação.
- A interface não altera a base de dados, as políticas RLS ou as funções SQL.
