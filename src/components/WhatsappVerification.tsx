import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cleanCode, EXPIRES_MINUTES, requestWhatsappCode, verifyWhatsappCode } from '@/lib/whatsapp-verification';
import { formatCountdown, nextCountdownValue, resendButtonState, verificationButtonState } from '@/lib/whatsapp-verification-ui';

type Props = { phone: string | null; phoneVerified: boolean; phoneSaved?: boolean; onVerified: () => Promise<void> };
type FeedbackKind = 'info' | 'success' | 'error';

export function WhatsappVerification({ phone, phoneVerified, phoneSaved = true, onVerified }: Props) {
  const [step, setStep] = useState<'idle' | 'code'>('idle');
  const [code, setCode] = useState('');
  const [phoneMasked, setPhoneMasked] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [expiresSeconds, setExpiresSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackKind, setFeedbackKind] = useState<FeedbackKind>('info');
  const inputRef = useRef<HTMLInputElement>(null);
  const autoSubmitRef = useRef(false);
  const buttonState = verificationButtonState({ hasPhone: Boolean(phone), phoneSaved, verified: phoneVerified, busy: sending });
  const resend = resendButtonState(resendSeconds, sending);

  useEffect(() => { if (step === 'code') inputRef.current?.focus(); }, [step]);
  const counting = resendSeconds > 0 || expiresSeconds > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => {
      setResendSeconds((value) => nextCountdownValue(value));
      setExpiresSeconds((value) => nextCountdownValue(value));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [counting]);

  if (!phone) return null;
  function message(value: string, kind: FeedbackKind = 'info') { setFeedback(value); setFeedbackKind(kind); }

  async function sendCode() {
    if (!phoneSaved || sending || resendSeconds > 0) return;
    setSending(true); setFeedback('');
    try {
      const result = await requestWhatsappCode();
      if (result.ok) {
        setPhoneMasked(result.phoneMasked);
        setResendSeconds(result.resendIn);
        setExpiresSeconds(result.expiresIn);
        setCode(''); autoSubmitRef.current = false; setStep('code');
        message('Código solicitado. Introduza os seis números recebidos.', 'success');
        return;
      }
      if (result.error === 'not_configured') { message('O envio por WhatsApp ainda não está disponível.'); return; }
      if (result.error === 'cooldown' && result.retryAfter) setResendSeconds(result.retryAfter);
      if (result.error === 'already_verified') await onVerified();
      message(result.message, result.error === 'network' || result.error === 'server_error' ? 'error' : 'info');
    } catch { message('Não foi possível pedir o código. Tente novamente.', 'error'); }
    finally { setSending(false); }
  }

  async function confirmCode(value: string) {
    if (value.length !== 6 || verifying) return;
    setVerifying(true);
    try {
      const result = await verifyWhatsappCode(value);
      message(result.message, result.status === 'verified' || result.status === 'already_verified' ? 'success' : 'error');
      if (result.status === 'verified' || result.status === 'already_verified') {
        setStep('idle'); setCode(''); await onVerified();
      } else if (result.status === 'expired' || result.status === 'too_many_attempts' || result.status === 'no_active_code') {
        setStep('idle'); setCode(''); setExpiresSeconds(0); autoSubmitRef.current = false;
      } else {
        autoSubmitRef.current = false;
        if (result.status === 'wrong_code') setCode('');
      }
    } catch { autoSubmitRef.current = false; message('Não foi possível confirmar o código. Tente novamente.', 'error'); }
    finally { setVerifying(false); }
  }

  function changeCode(value: string) {
    const next = cleanCode(value); setCode(next);
    if (next.length < 6) { autoSubmitRef.current = false; return; }
    if (!autoSubmitRef.current) { autoSubmitRef.current = true; void confirmCode(next); }
  }

  if (phoneVerified) return (
    <div className='mt-2 flex min-h-11 items-center gap-2 text-sm text-success-ink' aria-live='polite'>
      <span className='luv-badge inline-flex items-center gap-1.5'><ShieldCheck className='size-4' />WhatsApp confirmado</span>
    </div>
  );

  return (
    <section className='mt-3 space-y-3' aria-label='Confirmação do WhatsApp'>
      <div className='flex flex-wrap items-center gap-2'>
        <span className='luv-badge inline-flex min-h-8 items-center gap-1.5'><MessageCircle className='size-4' />Por confirmar</span>
        {buttonState === 'save-first' ? <span className='text-xs text-muted-foreground'>Guarde primeiro o número.</span> : null}
      </div>
      {step === 'idle' ? (
        <Button type='button' variant='outline' className='min-h-11 w-full rounded-full font-bold sm:w-auto' disabled={buttonState !== 'ready' || resendSeconds > 0} onClick={() => void sendCode()}>
          {sending ? <Loader2 className='size-4 animate-spin' /> : <MessageCircle className='size-4' />}
          {resendSeconds > 0 ? resend.label : 'Confirmar WhatsApp'}
        </Button>
      ) : (
        <div className='space-y-3 rounded-2xl border border-border/70 bg-muted/30 p-4'>
          <p className='text-sm text-foreground'>Enviámos um código para <strong>{phoneMasked || 'o número guardado no seu perfil'}</strong>.</p>
          <label className='block text-sm font-semibold' htmlFor='whatsapp-verification-code'>Código de 6 números</label>
          <input ref={inputRef} id='whatsapp-verification-code' type='text' inputMode='numeric' autoComplete='one-time-code' pattern='[0-9 ]*' maxLength={12} value={code}
            onChange={(event) => changeCode(event.target.value)}
            onPaste={(event) => { event.preventDefault(); changeCode(event.clipboardData.getData('text')); }}
            disabled={verifying} aria-describedby='whatsapp-code-help'
            className='h-12 w-full rounded-xl border border-input bg-background px-4 text-center text-xl font-bold tracking-[0.35em] outline-none focus-visible:ring-2 focus-visible:ring-ring' />
          <p id='whatsapp-code-help' className='text-xs text-muted-foreground'>O código é válido durante {EXPIRES_MINUTES} minutos.{expiresSeconds > 0 ? ' Tempo restante: ' + formatCountdown(expiresSeconds) + '.' : ''}</p>
          {expiresSeconds === 0 ? <p className='text-xs font-medium text-warning-ink'>O prazo pode ter terminado. Se o código expirar, peça um novo.</p> : null}
          <Button type='button' className='min-h-11 w-full rounded-full font-bold' disabled={code.length !== 6 || verifying} onClick={() => void confirmCode(code)}>
            {verifying ? <Loader2 className='size-4 animate-spin' /> : <CheckCircle2 className='size-4' />}Confirmar
          </Button>
          <Button type='button' variant='outline' className='min-h-11 w-full rounded-full' disabled={resend.disabled} onClick={() => void sendCode()}>{resend.label}</Button>
        </div>
      )}
      {feedback ? <p role='status' aria-live='polite' className={feedbackKind === 'success' ? 'text-sm font-medium text-success-ink' : feedbackKind === 'error' ? 'text-sm font-medium text-destructive' : 'text-sm text-muted-foreground'}>{feedback}</p> : null}
    </section>
  );
}
