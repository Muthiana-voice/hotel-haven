-- Parte 4: escala da nota 0 a 5 e campo "pagar no hotel" (idempotente, sem apagar dados)

-- 1) Nota entre 0 e 5 (NOT VALID: não revalida linhas existentes, que já estão entre 4,5 e 4,9)
alter table public.hotels drop constraint if exists hotels_rating_check;
alter table public.hotels
  add constraint hotels_rating_check check (rating is null or (rating >= 0 and rating <= 5)) not valid;

-- 2) O hotel aceita pagamento no hotel? (todos os hotéis atuais aceitam)
alter table public.hotels add column if not exists pay_at_hotel boolean not null default true;
