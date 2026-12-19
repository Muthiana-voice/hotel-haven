import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { formatCountdown, getStartVerificationMessage, nextCountdownValue, whatsappConfirmationLink } from '@/lib/whatsapp-verification-ui';

type Props = { phone: string | null; phoneVerified: boolean; phoneSaved?: boolean; onVerified: () => Promise<void> };
type StartResult = { status?: string; code?: string; business_number?: string; expires_in?: number; retry_after?: number };

export function WhatsappVerification({ phone, phoneVerified, phoneSaved = true, onVerified }: Props) {
  const [starting, setStarting] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [businessNumber, setBusinessNumber] = useState('');
  const [expiresIn, setExpiresIn] = useState(900);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [retryAfter, setRetryAfter] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [feedbackError, setFeedbackError] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (retryAfter <= 0) return;
    const timer = window.setInterval(() => setRetryAfter(nextCountdownValue), 1000);
    return () => window.clearInterval(timer);
  }, [retryAfter > 0]);

  useEffect(() => {
    if (!waiting) return;
    let cancelled = false;
    const expiresAt = Date.now() + expiresIn * 1000;

    async function checkVerification() {
      if (cancelled) return;
      try {
        const { data: userResult, error: userError } = await supabase.auth.getUser();
        if (userError || !userResult.user) throw userError ?? new Error('Sessão não disponível.');
        const query = await supabase.from('profiles').select('phone_verified_at' as string).eq('id', userResult.user.id).maybeSingle();
        const profile = query as unknown as { data: { phone_verified_at: string | null } | null; error: { message: string } | null };
        if (profile.error) throw new Error(profile.error.message);
        if (profile.data?.phone_verified_at) {
          if (!cancelled) {
            setWaiting(false);
            setCode(null);
            setExpired(false);
            setFeedback('WhatsApp confirmado com sucesso.');
            setFeedbackError(false);
            await onVerified();
          }
          return;
        }
      } catch {
        // Uma falha momentânea de leitura não termina a espera.
      }
      if (cancelled) return;
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        setWaiting(false);
        setExpired(true);
        setFeedback('O prazo de confirmação terminou. Gere um novo código para tentar novamente.');
        setFeedbackError(false);
        return;
      }
      window.setTimeout(checkVerification, 3000);
    }

    setSecondsLeft(expiresIn);
    void checkVerification();
    return () => { cancelled = true; };
  }, [waiting, expiresIn, onVerified]);

  if (!phone) return null;

  async function startVerification() {
    if (!phoneSaved || starting || retryAfter > 0 || waiting) return;
    setStarting(true);
    setFeedback('');
    setExpired(false);
    try {
      const rpc = (supabase as unknown as {
        rpc: (name: string, args: Record<string, never>) => Promise<{ data: unknown; error: { message: string } | null }>;
      }).rpc.bind(supabase);
      const { data, error } = await rpc('start_whatsapp_verification', {});
      if (error) throw new Error(error.message);
      const result = (Array.isArray(data) ? data[0] : data) as StartResult | null;
      if (!result?.status) {
        setFeedback('Não foi possível iniciar a confirmação. Tente novamente.');
        setFeedbackError(true);
        return;
      }
      if (result.status === 'ok') {
        if (!result.code || !result.business_number) {
          setFeedback('Não foi possível preparar a ligação ao WhatsApp. Tente novamente.');
          setFeedbackError(true);
          return;
        }
        setCode(result.code);
        setBusinessNumber(result.business_number);
        setExpiresIn(typeof result.expires_in === 'number' ? result.expires_in : 900);
        setWaiting(true);
        setFeedback('Abra o WhatsApp e envie a mensagem pré-preenchida.');
        setFeedbackError(false);
        return;
      }
      if (result.status === 'already_verified') await onVerified();
      if (result.status === 'cooldown' && typeof result.retry_after === 'number') setRetryAfter(result.retry_after);
      setFeedback(getStartVerificationMessage(result.status));
      setFeedbackError(false);
    } catch {
      setFeedback('Não foi possível iniciar a confirmação. Verifique a ligação e tente novamente.');
      setFeedbackError(true);
    } finally {
      setStarting(false);
    }
  }

  if (phoneVerified) {
    return <div className='mt-2 flex min-h-11 items-center gap-2 text-sm' aria-live='polite'>
      <span className='luv-badge inline-flex items-center gap-1.5'><ShieldCheck className='size-4' />WhatsApp confirmado</span>
    </div>;
  }

  const waLink = code && businessNumber ? whatsappConfirmationLink(businessNumber, code) : null;
  const canStart = phoneSaved && !starting && !waiting && retryAfter === 0;

  return (
    <section className='mt-3 space-y-3' aria-label='Confirmação do WhatsApp'>
      <div className='flex flex-wrap items-center gap-2'>
        <span className='luv-badge inline-flex min-h-8 items-center gap-1.5'><MessageCircle className='size-4' />Por confirmar</span>
        {!phoneSaved ? <span className='text-xs text-muted-foreground'>Guarde primeiro o número.</span> : null}
      </div>
      {!waiting ? (
        <Button type='button' variant='outline' className='min-h-11 w-full rounded-full font-bold sm:w-auto' disabled={!canStart} onClick={() => void startVerification()}>
          {starting ? <Loader2 className='size-4 animate-spin' /> : <MessageCircle className='size-4' />}
          {retryAfter > 0 ? 'Aguarde ' + formatCountdown(retryAfter) : expired ? 'Gerar novo código' : 'Confirmar WhatsApp'}
        </Button>
      ) : (
        <div className='space-y-3 rounded-2xl border border-border/70 bg-muted/30 p-4'>
          <p className='text-sm font-semibold text-foreground'>Abra o WhatsApp e envie a mensagem pré-preenchida.</p>
          {waLink ? <a href={waLink} target='_blank' rel='noopener noreferrer'
            className='inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto'>
            <ExternalLink className='size-4' />Abrir WhatsApp
          </a> : null}
          <div className='rounded-xl border bg-background p-3 text-sm'>
            <p className='text-xs font-semibold text-muted-foreground'>Número de destino</p>
            <p className='mt-1 font-semibold'>+{businessNumber.replace(/\D/g, '')}</p>
            <p className='mt-3 text-xs font-semibold text-muted-foreground'>Código de confirmação</p>
            <p className='mt-1 select-all font-mono text-xl font-bold tracking-[0.2em]'>{code}</p>
            <p className='mt-2 text-xs text-muted-foreground'>Se a ligação não abrir, envie manualmente: «Confirmo o meu número no LUV CONECT. Código: {code}».</p>
          </div>
          <p className='flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground' role='status' aria-live='polite'>
            <Loader2 className='size-4 animate-spin' />A aguardar confirmação… {formatCountdown(secondsLeft)}
          </p>
        </div>
      )}
      {feedback ? <p role='status' aria-live='polite' className={feedbackError ? 'text-sm font-medium text-destructive' : 'text-sm text-muted-foreground'}>{feedback}</p> : null}
    </section>
  );
}
