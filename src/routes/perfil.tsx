import { useEffect, useState, type FormEvent } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Eye, EyeOff, Loader2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { AvatarUploader } from '@/components/AvatarUploader';
import { WhatsappVerification } from '@/components/WhatsappVerification';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useSignOut } from '@/lib/auth';
import { formatMzPhone, normalizeMzPhone } from '@/lib/phone';
import { passwordProblem } from '@/lib/password';
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';
import { ALL_COUNTRY, clearProvinceSelection, readProvinceSelection, saveProvinceSelection } from '@/lib/province-preference';
import { ROLE_LABEL, useAccount, type Account } from '@/lib/use-account';

export const Route = createFileRoute('/perfil')({
  head: () => ({ meta: [{ title: 'O meu perfil — LUV CONECT' }] }),
  component: ProfilePage,
});

const input = 'mt-1.5 h-12 w-full rounded-2xl border border-input bg-background px-4 text-[15px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15';

function ProfilePage() {
  const { loading, account, refresh } = useAccount();
  const signOut = useSignOut();

  return (
    <main className='luv-content-page mx-auto w-full max-w-3xl px-4 py-8 pb-28 sm:px-6 sm:py-12 md:pb-14'>
      <header className='relative isolate overflow-hidden rounded-[2rem] border bg-hero p-6 shadow-soft sm:p-9'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative'>
          <p className='text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary'>A sua conta LUV CONECT</p>
          <h1 className='mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl'>O meu perfil</h1>
          <p className='mt-2 text-sm text-muted-foreground'>Gira os seus dados pessoais, contactos e segurança da conta.</p>
        </div>
      </header>
      {loading ? (
        <p className='mt-6 text-muted-foreground'>A carregar…</p>
      ) : account ? (
        <div className='mt-5 space-y-5'>
          <div className='flex flex-col items-center gap-3 rounded-[1.6rem] border bg-card p-6 text-center shadow-soft'>
            <AvatarUploader userId={account.id} initials={account.initials} />
            <div>
              <p className='text-lg font-bold'>{account.name}</p>
              {account.email && <p className='text-sm text-muted-foreground'>{account.email}</p>}
              {account.role && <p className='mt-1 text-xs font-semibold text-violet-ink'>{ROLE_LABEL[account.role]}</p>}
            </div>
          </div>
          {account.needsProfile && (
            <p className='rounded-2xl border border-primary/10 bg-primary/5 p-4 text-sm text-foreground'>
              Falta completar o perfil para poder reservar.{' '}
              <Link to='/completar-perfil' search={{}} className='font-semibold underline'>Completar agora</Link>
            </p>
          )}
          <PersonalDataForm account={account} onSaved={refresh} />
          <ProvincePreference />
          <PasswordForm account={account} onSaved={refresh} />
          <p className='rounded-2xl border bg-card p-4 text-sm font-semibold text-muted-foreground shadow-sm'>Idioma e moeda: PT · MZN</p>
          <Button type='button' variant='outline' className='h-12 w-full rounded-full' onClick={() => void signOut()}>
            <LogOut />Terminar sessão
          </Button>
        </div>
      ) : (
        <div className='mt-6 grid place-items-center gap-3 rounded-3xl border border-dashed bg-card px-6 py-14 text-center'>
          <p className='font-semibold'>Entre para ver o seu perfil</p>
          <Button asChild className='rounded-full'><Link to='/auth'>Entrar ou criar conta</Link></Button>
        </div>
      )}
    </main>
  );
}

function PersonalDataForm({ account, onSaved }: { account: Account; onSaved: () => Promise<void> }) {
  const [firstName, setFirstName] = useState(account.firstName ?? '');
  const [lastName, setLastName] = useState(account.lastName ?? '');
  const [phone, setPhone] = useState(account.phone ? formatMzPhone(account.phone) : '');
  const [busy, setBusy] = useState(false);
  const isGuest = account.role === 'cliente';

  // Se a conta mudar (por exemplo, depois de guardar), mantém o formulário em sintonia.
  useEffect(() => {
    setFirstName(account.firstName ?? '');
    setLastName(account.lastName ?? '');
    setPhone(account.phone ? formatMzPhone(account.phone) : '');
  }, [account.firstName, account.lastName, account.phone]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = firstName.trim();
    const last = lastName.trim();
    const phoneText = phone.trim();
    const phoneE164 = phoneText ? normalizeMzPhone(phoneText) : null;
    if (first.length < 2 || last.length < 2) { toast.error('Indique o seu nome e o apelido.'); return; }
    if (phoneText && !phoneE164) { toast.error('Indique um número de WhatsApp de Moçambique válido, por exemplo 84 123 4567.'); return; }
    if (isGuest && !phoneE164) { toast.error('O WhatsApp é necessário para reservar.'); return; }
    setBusy(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ first_name: first, last_name: last, full_name: first + ' ' + last, phone: phoneE164 })
        .eq('id', account.id);
      if (error) throw new Error(error.message);
      await onSaved();
      toast.success('Dados guardados.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível guardar os dados.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className='space-y-4 rounded-[1.6rem] border bg-card p-5 shadow-soft sm:p-6'>
      <h2 className='font-display text-lg font-extrabold'>Dados pessoais</h2>
      <div className='grid grid-cols-2 gap-3'>
        <label className='block text-sm font-medium'>Nome
          <input required minLength={2} maxLength={60} value={firstName} onChange={(e) => setFirstName(e.target.value)} className={input} autoComplete='given-name' />
        </label>
        <label className='block text-sm font-medium'>Apelido
          <input required minLength={2} maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} className={input} autoComplete='family-name' />
        </label>
      </div>
      <label className='block text-sm font-medium'>WhatsApp
        <input type='tel' inputMode='tel' required={isGuest} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder='84 123 4567' className={input} autoComplete='tel' />
        <span className='mt-1.5 block text-xs text-muted-foreground'>Número de Moçambique (+258). O hotel usa-o para confirmar as suas reservas.</span>
      </label>
      <WhatsappVerification phone={account.phone} phoneVerified={account.phoneVerified} phoneSaved={normalizeMzPhone(phone) === account.phone} onVerified={onSaved} />
      <Button type='submit' className='h-11 w-full rounded-full font-bold' disabled={busy}>
        {busy ? <><Loader2 className='animate-spin' />A guardar…</> : 'Guardar dados'}
      </Button>
    </form>
  );
}

function PasswordForm({ account, onSaved }: { account: Account; onSaved: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = account.needsPassword ? 'Criar palavra-passe' : 'Alterar palavra-passe';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem) { toast.error(problem); return; }
    if (password !== confirmPassword) { toast.error('As palavras-passe não coincidem.'); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
      if (error) throw new Error(error.message);
      setPassword('');
      setConfirmPassword('');
      await onSaved();
      toast.success('Palavra-passe actualizada.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível actualizar a palavra-passe.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className='space-y-4 rounded-[1.6rem] border bg-card p-5 shadow-soft sm:p-6'>
      <h2 className='font-display text-lg font-extrabold'>{title}</h2>
      <label className='block text-sm font-medium'>Nova palavra-passe
        <input type={show ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} autoComplete='new-password' />
        <span className='mt-1.5 block text-xs text-muted-foreground'>Mínimo de 8 caracteres, com letras e pelo menos um número.</span>
      </label>
      <label className='block text-sm font-medium'>Confirmar palavra-passe
        <input type={show ? 'text' : 'password'} required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={input} autoComplete='new-password' />
      </label>
      <button type='button' onClick={() => setShow((v) => !v)} className='inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline'>
        {show ? <EyeOff className='size-4' /> : <Eye className='size-4' />}{show ? 'Ocultar' : 'Mostrar'} palavra-passe
      </button>
      <Button type='submit' variant='outline' className='h-11 w-full rounded-full font-bold' disabled={busy}>
        {busy ? <><Loader2 className='animate-spin' />A guardar…</> : title}
      </Button>
    </form>
  );
}

const AUTO_PROVINCE = 'auto';

function ProvincePreference() {
  const [value, setValue] = useState(AUTO_PROVINCE);

  // O valor guardado só existe no navegador, por isso lê-se depois de a página abrir.
  useEffect(() => {
    const saved = readProvinceSelection();
    if (saved?.source === 'manual') setValue(saved.province || ALL_COUNTRY);
  }, []);

  function change(next: string) {
    setValue(next);
    if (next === AUTO_PROVINCE) {
      clearProvinceSelection();
      toast.success('A província passa a ser escolhida pela sua localização.');
      return;
    }
    saveProvinceSelection({ province: next === ALL_COUNTRY ? '' : next, source: 'manual' });
    toast.success('Província guardada: ' + next + '.');
  }

  return (
    <section className='space-y-3 rounded-[1.6rem] border bg-card p-5 shadow-soft sm:p-6'>
      <h2 className='font-display text-lg font-extrabold'>Província</h2>
      <label className='block text-sm font-medium'>Mostrar hotéis de
        <select value={value} onChange={(e) => change(e.target.value)} className={input}>
          <option value={AUTO_PROVINCE}>Automático (pela minha localização)</option>
          <option value={ALL_COUNTRY}>{ALL_COUNTRY}</option>
          {MOZAMBIQUE_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <span className='mt-1.5 block text-xs text-muted-foreground'>Por omissão, o LUV CONECT detecta a província onde está. Escolha uma só se quiser ver outra.</span>
      </label>
    </section>
  );
}
