import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';

type Review = { id: string; user_id: string; author_name: string | null; rating: number; comment: string | null };

// A tabela ainda não está nos tipos gerados do Supabase.
const reviewsTable = () => (supabase as any).from('hotel_reviews');

export function HotelReviews({ hotelId }: { hotelId: string }) {
  const { account } = useAccount();
  const client = useQueryClient();
  const { data = [], isError, isPending } = useQuery({
    queryKey: ['reviews', hotelId],
    queryFn: async () => {
      const { data, error } = await reviewsTable().select('id,user_id,author_name,rating,comment')
        .eq('hotel_id', hotelId).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data as Review[];
    },
  });
  const mine = data.find((review) => review.user_id === account?.id);
  const [stars, setStars] = useState<number | null>(null);
  const [comment, setComment] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = stars ?? mine?.rating ?? 0;
  const text = comment ?? mine?.comment ?? '';

  async function save() {
    if (!account) return;
    setSaving(true);
    const { error } = await reviewsTable().upsert(
      { hotel_id: hotelId, user_id: account.id, rating: value, comment: text.trim() || null },
      { onConflict: 'hotel_id,user_id' },
    );
    setSaving(false);
    if (error) {
      toast.error(error.code === '42501' ? 'Não pode avaliar este hotel.' : 'Não foi possível guardar a avaliação.');
      return;
    }
    toast.success('Avaliação guardada. Obrigado!');
    for (const queryKey of [['reviews', hotelId], ['hotel', hotelId], ['hotels']]) void client.invalidateQueries({ queryKey });
  }

  return (
    <section id="avaliacoes" className="mx-auto -mt-20 w-full max-w-[1440px] px-4 pb-28 sm:px-6 lg:px-8">
      <div className="space-y-4 rounded-[1.75rem] border bg-card p-5 shadow-soft sm:p-7">
        <h2 className="font-display text-2xl font-extrabold text-foreground">Avaliações</h2>
        {account ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{mine ? 'A sua avaliação (pode alterar)' : 'Dê a sua nota a este hotel'}</p>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={n + (n === 1 ? ' estrela' : ' estrelas')} aria-pressed={value === n} onClick={() => setStars(n)} className="grid size-11 place-items-center">
                  <Star className={'size-8 ' + (n <= value ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground')} />
                </button>
              ))}
            </div>
            <textarea value={text} onChange={(event) => setComment(event.target.value)} maxLength={500} rows={3} aria-label="Comentário" placeholder="Como foi a sua experiência? (opcional)" className="w-full rounded-xl border bg-background p-3 text-sm" />
            <Button type="button" className="h-11 w-full rounded-full font-bold sm:w-auto sm:px-8" disabled={!value || saving} onClick={() => void save()}>
              {saving ? 'A guardar…' : 'Enviar avaliação'}
            </Button>
          </div>
        ) : (
          <Button asChild className="h-11 rounded-full px-6 font-bold"><Link to="/auth">Entrar para avaliar</Link></Button>
        )}
        {isError ? (
          <p role="alert" className="text-sm text-destructive">Não foi possível carregar as avaliações.</p>
        ) : isPending ? (
          <p className="text-sm text-muted-foreground">A carregar avaliações…</p>
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ainda não há avaliações.</p>
        ) : (
          <ul className="divide-y border-t">
            {data.map((review) => (
              <li key={review.id} className="space-y-1 py-3">
                <p className="text-sm font-bold text-foreground">
                  {review.author_name} <span className="text-amber-500" aria-label={review.rating + ' de 5'}>{'★'.repeat(review.rating)}</span>
                </p>
                {review.comment && <p className="break-words text-sm text-muted-foreground">{review.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
