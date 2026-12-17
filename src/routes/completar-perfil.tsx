import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createFileRoute, Link, useNavigate, useRouter } from '@tanstack/react-router';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { normalizeMzPhone, formatMzPhone } from '@/lib/phone';
import { passwordProblem } from '@/lib/password';
import { safeNext } from '@/lib/profile';
import { useAccount } from '@/lib/use-account';

export const Route = createFileRoute('/completar-perfil')({
  head: () => ({ meta: [{ title: 'Complete o seu perfil — LUV CONECT' }] }),
  validateSearch: (search: Record<string, unknown>): { next?: string | undefined } => ({ next: safeNext(search['next']) }),
  component: CompleteProfilePage,
});

const input = 'mt-1.5 h-12 w-full rounded-2xl border border-input bg-background px-4 text-[15px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15';

function CompleteProfilePage() {
  const { next } = Route.useSearch();
  const { loading, account, refresh } = useAccount();
  const router = useRouter();
  const navigate = useNavigate();
  const leaving = useRef(false);
  const [filled, setFilled] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    if (next) router.history.push(next);
    else void navigate({ to: '/', search: {}, replace: true });
  }

  // Preenche o formulário uma única vez com o que já existe (por exemplo, nome e apelido vindos do Google).
  useEffect(() => {
    if (!account || filled) return;
    setFirstName(account.firstName ?? '');
    setLastName(account.lastName ?? '');
    setPhone(account.phone ? formatMzPhone(account.phone) : '');
    setFilled(true);
  }, [account, filled]);

  // Quem já tem tudo preenchido não precisa desta página.
  useEffect(() => {
    if (account && !account.needsProfile) leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    const first = firstName.trim();
    const last = lastName.trim();
    const phoneE164 = normalizeMzPhone(phone);
    if (first.length < 2 || last.length < 2) { toast.error('Indique o seu nome e o apelido.'); return; }
    if (!phoneE164) { toast.error('Indique um número de WhatsApp de Moçambique válido, por exemplo 84 123 4567.'); return; }
    if (account.needsPassword) {
      const problem = passwordProblem(password);
      if (problem) { toast.error(problem); return; }
      if (password !== confirmPassword) { toast.error('As palavras-passe não coincidem.'); return; }
    }
    setBusy(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ first_name: first, last_name: last, full_name: first + ' ' + last, phone: phoneE164 })
        .eq('id', account.id);
      if (error) throw new Error(error.message);
      if (account.needsPassword) {
        const { error: passwordError } = await supabase.auth.updateUser({ password, data: { has_password: true } });
        if (passwordError) throw new Error(passwordError.message);
      }
      await refresh();
      toast.success('Perfil actualizado.');
      leave();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível guardar o perfil.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className='luv-content-page mx-auto w-full max-w-3xl px-4 py-8 pb-28 sm:py-12 md:pb-14'>
      <section className='relative isolate overflow-hidden rounded-[2rem] border bg-hero p-6 shadow-soft sm:p-9'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative'>
          <p className='text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary'>A sua conta LUV CONECT</p>
          <h1 className='mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl'>Complete o seu perfil</h1>
          <p className='mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground'>Só precisamos de alguns dados para facilitar a confirmação das suas reservas.</p>
        </div>
      </section>
      <section className='mt-5 rounded-[2rem] border bg-card p-5 shadow-soft sm:p-8'>
      {loading ? (
        <p className='mt-6 text-muted-foreground'>A carregar…</p>
      ) : !account ? (
        <div className='mt-6 grid place-items-center gap-3 rounded-3xl border border-dashed bg-card px-6 py-14 text-center'>
          <p className='font-semibold'>Entre para continuar</p>
          <Button asChild className='rounded-full'><Link to='/auth'>Entrar ou criar conta</Link></Button>
        </div>
      ) : (
        <form onSubmit={submit} className='space-y-5'>
          <p className='text-sm text-muted-foreground'>
            Precisamos do seu nome e do seu WhatsApp para que o hotel possa confirmar a reserva.
            {account.needsPassword && ' Como entrou com o Google, crie também uma palavra-passe para poder entrar com o e-mail.'}
          </p>
          <div className='grid grid-cols-2 gap-3'>
            <label className='block text-sm font-medium'>Nome
              <input required minLength={2} maxLength={60} value={firstName} onChange={(e) => setFirstName(e.target.value)} className={input} autoComplete='given-name' />
            </label>
            <label className='block text-sm font-medium'>Apelido
              <input required minLength={2} maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} className={input} autoComplete='family-name' />
            </label>
          </div>
          <label className='block text-sm font-medium'>WhatsApp
            <input type='tel' inputMode='tel' required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder='84 123 4567' className={input} autoComplete='tel' />
            <span className='mt-1.5 block text-xs text-muted-foreground'>Número de Moçambique (+258).</span>
          </label>
          {account.needsPassword && (
            <>
              <label className='block text-sm font-medium'>Criar palavra-passe
                <input type={showPassword ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} autoComplete='new-password' />
                <span className='mt-1.5 block text-xs text-muted-foreground'>Mínimo de 8 caracteres, com letras e pelo menos um número.</span>
              </label>
              <label className='block text-sm font-medium'>Confirmar palavra-passe
                <input type={showPassword ? 'text' : 'password'} required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={input} autoComplete='new-password' />
              </label>
              <button type='button' onClick={() => setShowPassword((v) => !v)} className='inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline'>
                {showPassword ? <EyeOff className='size-4' /> : <Eye className='size-4' />}{showPassword ? 'Ocultar' : 'Mostrar'} palavra-passe
              </button>
            </>
          )}
          <Button type='submit' className='h-12 w-full rounded-full text-base font-bold' disabled={busy}>
            {busy ? <><Loader2 className='animate-spin' />A guardar…</> : 'Guardar e continuar'}
          </Button>
        </form>
      )}
      </section>
    </main>
  );
}
