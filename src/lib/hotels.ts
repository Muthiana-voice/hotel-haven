import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// A descoberta pública só devolve hotéis aprovados e não suspensos
// (a política RLS hotels_public_read_approved garante o mesmo no servidor).

export const hotelsQuery = (city?: string) =>
  queryOptions({
    queryKey: ['hotels', city ?? ''],
    queryFn: async () => {
      // Os quartos vêm juntos para mostrar o preço "a partir de" e o pequeno-almoço.
      // Os filtros vêm antes de .order(): depois de ordenar já não se pode filtrar no tipo do cliente.
      let q = supabase
        .from('hotels')
        .select('*, rooms(id, price_per_night, amenities, capacity)')
        .eq('approved', true)
        .eq('paused', false);
      if (city) q = q.ilike('city', '%' + city + '%');
      const { data, error } = await q.order('rating', { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    },
  });

// Sem filtros de aprovação: a política RLS decide quem vê o quê. Visitantes só vêem hotéis aprovados
// e ativos; o dono e o administrador geral também vêem os pendentes (pré-visualização).
export const hotelQuery = (id: string) =>
  queryOptions({
    queryKey: ['hotel', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hotels')
        .select('*, rooms(*)')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
