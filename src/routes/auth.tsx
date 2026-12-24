import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Eye, EyeOff, KeyRound, MailCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Logo, LogoMark } from '@/components/Logo';
import { Turnstile } from '@/components/Turnstile';
import type { User } from '@supabase/supabase-js';
import { useAfterLogin } from '@/lib/after-login';
import { normalizeMzPhone } from '@/lib/phone';
import { passwordProblem } from '@/lib/password';
import { friendlyAuthError } from '@/lib/account-status';
import { reportClientError } from '@/lib/client-error-report';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export const Route = createFileRoute('/auth')({ component: AuthPage });

// Estilo neumórfico: aplicado só nesta página, com valores fixos (sem alterar o tema global).
// Textos escuros sobre fundo claro para manter bom contraste; ações principais em azul sólido.
const SOFT = 'shadow-sm';

const field = 'mt-2 h-12 w-full rounded-2xl border border-input bg-background px-4 text-[15px] text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15';
const primaryBtn = 'h-12 w-full rounded-full bg-primary text-base font-bold text-primary-foreground shadow-lift transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60';
const softBtn = 'flex h-12 w-full items-center justify-center gap-3 rounded-full border bg-card px-4 text-[15px] font-semibold text-foreground transition hover:border-primary/30 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60 ' + SOFT;
const legalLink = 'font-semibold text-primary underline underline-offset-2 hover:opacity-80';

const RESEND_COOLDOWN_SECONDS = 60;

/** Traduz as mensagens técnicas mais comuns do Supabase Auth para português. */
function ptAuthError(message: string): string {
  // A mensagem técnica original vai para os logs do Render; ao visitante mostra-se a versão em português.
  reportClientError(new Error('[auth] ' + message), 'auth');
  if (/captcha/i.test(message)) return 'Aguarde a verificação de segurança terminar e tente novamente.';
  if (/invalid login credentials/i.test(message)) return 'E-mail ou palavra-passe incorretos.';
  if (/user already registered|already been registered/i.test(message)) return 'Este e-mail já tem conta. Entre, ou use "Esqueci a palavra-passe".';
  if (/rate limit|too many requests|over_email_send_rate_limit|for security purposes/i.test(message)) return 'Foram feitos demasiados pedidos. Aguarde alguns minutos e tente novamente.';
  if (/error sending|sending.*email|unexpected_failure|smtp/i.test(message)) return 'Não foi possível enviar o e-mail neste momento. Tente novamente dentro de alguns minutos.';
  if (/password should be at least|weak password/i.test(message)) return 'A palavra-passe é demasiado fraca. Use pelo menos 8 caracteres, com letras e números.';
  if (/signup.*disabled|signups not allowed/i.test(message)) return 'Neste momento não é possível criar contas novas.';
  if (/token has expired|otp.*expired|invalid.*(token|otp)|token.*invalid/i.test(message)) return 'Código inválido ou expirado. Confira os números ou peça um novo código.';
  if (/failed to fetch|network/i.test(message)) return 'Sem ligação ao servidor. Verifique a internet e tente novamente.';
  return friendlyAuthError(message);
}

function GoogleGlyph() {
  return (
    <svg viewBox='0 0 24 24' className='size-5' aria-hidden='true'>
      <path fill='#4285F4' d='M22.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h5.9a5.04 5.04 0 0 1-2.19 3.31v2.75h3.54c2.07-1.9 3.25-4.72 3.25-8.09Z' />
      <path fill='#34A853' d='M12 23c2.97 0 5.46-.98 7.28-2.66l-3.54-2.75c-.98.66-2.24 1.05-3.74 1.05-2.87 0-5.3-1.94-6.17-4.55H2.17v2.84A11 11 0 0 0 12 23Z' />
      <path fill='#FBBC05' d='M5.83 13.09a6.6 6.6 0 0 1 0-4.18V6.07H2.17a11 11 0 0 0 0 9.86l3.66-2.84Z' />
      <path fill='#EA4335' d='M12 5.36c1.62 0 3.07.56 4.21 1.65l3.15-3.15C17.46 2.1 14.97 1 12 1A11 11 0 0 0 2.17 7.07l3.66 2.84C6.7 7.3 9.13 5.36 12 5.36Z' />
    </svg>
  );
}

function AuthPage() {
  const afterLogin = useAfterLogin();
  const navigate = useNavigate();
  const redirected = useRef(false);
  const recoveryRef = useRef(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // Para criar conta (por e-mail ou Google) é preciso aceitar os Termos e a Política de Privacidade.
  const [accepted, setAccepted] = useState(false);
  // E-mail à espera de confirmação por código (OTP): mostra o ecrã "Escreva o código", com reenvio.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [pendingCode, setPendingCode] = useState('');
  // "Esqueci a palavra-passe": ecrã próprio, com o seu próprio campo de e-mail.
  const [forgot, setForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  // Recuperação de palavra-passe por código (OTP): e-mail a que o código foi enviado e código escrito.
  const [otpEmail, setOtpEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  // Verificação anti-robôs: o código é usado uma vez e depois pede-se outro.
  const captcha = useRef<string | undefined>(undefined);
  const [captchaRound, setCaptchaRound] = useState(0);
  const storeCaptcha = useCallback((token: string | undefined) => { captcha.current = token; }, []);
  const renewCaptcha = () => setCaptchaRound((round) => round + 1);

  const isRegister = mode === 'register';
  const consentMissing = isRegister && !accepted;

  // Contagem decrescente do botão "Reenviar".
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Link de recuperação de palavra-passe (alternativa ao código): mostra o formulário de nova
  // palavra-passe e impede o redireccionamento automático.
  useEffect(() => {
    if (/type=recovery/.test(window.location.hash + window.location.search)) {
      recoveryRef.current = true;
      setRecovering(true);
    }
  }, []);

  // Se o fornecedor OAuth regressar a esta página em vez de /auth/callback,
  // conclui o login assim que o Supabase publicar a sessão autenticada.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        recoveryRef.current = true;
        setRecovering(true);
        return;
      }
      if (event === 'SIGNED_IN' && session && !redirected.current && !recoveryRef.current) {
        redirected.current = true;
        const user = session.user;
        // Não se fazem chamadas ao Supabase dentro deste callback: adia-se para evitar bloqueios.
        setTimeout(() => { void afterLogin(user); }, 0);
      }
    });
    return () => subscription.unsubscribe();
  }, [afterLogin]);

  // O cargo (hotel ou administração) nunca é escolhido aqui: é atribuído pelo administrador principal.
  // Depois de entrar, cada pessoa é levada ao painel que o seu cargo permite.
  async function finishLogin(user: User | null | undefined) {
    if (redirected.current) return;
    redirected.current = true;
    await afterLogin(user);
  }

  async function signInWithGoogle() {
    if (consentMissing) { toast.error('Aceite os Termos e a Política de Privacidade para criar a conta.'); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/auth/callback' },
      });
      if (error) throw error;
    } catch (error) {
      toast.error(error instanceof Error ? ptAuthError(error.message) : 'Não foi possível iniciar a autenticação com Google.');
      setBusy(false);
    }
  }

  // Pede ao Supabase um novo código de confirmação de conta.
  async function resendConfirmation() {
    if (!pendingEmail || cooldown > 0) return;
    setBusy(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: pendingEmail,
      options: { emailRedirectTo: window.location.origin + '/auth/callback', captchaToken: captcha.current },
    });
    renewCaptcha();
    setBusy(false);
    if (error) { toast.error(ptAuthError(error.message)); return; }
    toast.success('Novo código enviado. Veja também a pasta de spam.');
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  // Valida o código de confirmação de conta; se estiver certo, a conta fica activa e entra-se logo.
  async function verifySignupCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingEmail) return;
    const token = pendingCode.replace(/\D/g, '');
    if (token.length < 6) { toast.error('Escreva o código completo que recebeu por e-mail.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: pendingEmail, token, type: 'signup' });
      if (error) throw error;
      toast.success('E-mail confirmado. Bem-vindo(a)!');
      setPendingEmail(null);
      setPendingCode('');
      await finishLogin(data.user ?? data.session?.user);
    } catch (error) {
      toast.error(error instanceof Error ? ptAuthError(error.message) : 'Não foi possível confirmar o código.');
    } finally { setBusy(false); }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let signUpData: { first_name: string; last_name: string; full_name: string; phone: string; terms_accepted_at: string } | null = null;
    if (isRegister) {
      const first = firstName.trim();
      const last = lastName.trim();
      const phoneE164 = normalizeMzPhone(phone);
      if (first.length < 2 || last.length < 2) { toast.error('Indique o seu nome e o apelido.'); return; }
      if (!phoneE164) { toast.error('Indique um número de WhatsApp de Moçambique válido, por exemplo 84 123 4567.'); return; }
      const problem = passwordProblem(password);
      if (problem) { toast.error(problem); return; }
      if (password !== confirmPassword) { toast.error('As palavras-passe não coincidem.'); return; }
      if (!accepted) { toast.error('Aceite os Termos e a Política de Privacidade para criar a conta.'); return; }
      signUpData = { first_name: first, last_name: last, full_name: first + ' ' + last, phone: phoneE164, terms_accepted_at: new Date().toISOString() };
    }
    setBusy(true);
    try {
      let user: User | null | undefined;
      if (isRegister && signUpData) {
        // Toda a conta nova é 'cliente'. Gestores de hotel e administradores
        // são promovidos pelo administrador principal.
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: signUpData, emailRedirectTo: window.location.origin + '/auth/callback', captchaToken: captcha.current },
        });
        if (error) throw error;
        // Com confirmação por e-mail, um e-mail já registado volta sem identidades (e sem erro).
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          toast.error('Este e-mail já tem conta. Entre, ou use "Esqueci a palavra-passe".');
          setMode('login');
          return;
        }
        if (!data.session) {
          // O Supabase enviou um código de confirmação por e-mail: mostra o ecrã para o escrever.
          setPendingEmail(email.trim());
          setPendingCode('');
          setCooldown(RESEND_COOLDOWN_SECONDS);
          setPassword('');
          setConfirmPassword('');
          return;
        }
        toast.success('Conta criada com sucesso.');
        user = data.session.user;
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(), password,
          options: { captchaToken: captcha.current },
        });
        if (error) throw error;
        toast.success('Sessão iniciada.');
        user = data.user;
      }
      await finishLogin(user);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!isRegister && /email not confirmed/i.test(message)) {
        // Conta criada mas ainda sem confirmação: mostra o ecrã do código. O envio precisa de
        // uma nova verificação anti-robôs, por isso é a pessoa que carrega em "Reenviar".
        setPendingEmail(email.trim());
        setPendingCode('');
        setCooldown(0);
        toast.error('Ainda não confirmou o seu e-mail. Carregue em "Reenviar código".');
        return;
      }
      toast.error(message ? ptAuthError(message) : 'Não foi possível autenticar.');
    } finally { renewCaptcha(); setBusy(false); }
  }

  // Passo 1 da recuperação: pede ao Supabase o envio do código por e-mail.
  async function requestRecoveryCode(target: string, isResend = false) {
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(target, { redirectTo: window.location.origin + '/auth', captchaToken: captcha.current });
    renewCaptcha();
    setBusy(false);
    if (error) { toast.error(ptAuthError(error.message)); return; }
    setForgot(false);
    setOtpEmail(target);
    setOtpCode('');
    setCooldown(RESEND_COOLDOWN_SECONDS);
    // Mensagem neutra: não revela se o e-mail tem conta.
    toast.success(isResend ? 'Novo código enviado. Veja também a pasta de spam.' : 'Se este e-mail tiver conta, enviámos um código. Veja também a pasta de spam.');
  }

  async function submitForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = resetEmail.trim();
    if (!value) { toast.error('Escreva o seu e-mail.'); return; }
    await requestRecoveryCode(value);
  }

  // Passo 2: valida o código. Se estiver certo, abre-se uma sessão de recuperação e segue-se
  // para o formulário de nova palavra-passe (sem redireccionar para o painel).
  async function verifyRecoveryCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!otpEmail) return;
    const token = otpCode.replace(/\D/g, '');
    if (token.length < 6) { toast.error('Escreva o código completo que recebeu por e-mail.'); return; }
    setBusy(true);
    recoveryRef.current = true;
    const { error } = await supabase.auth.verifyOtp({ email: otpEmail, token, type: 'recovery' });
    setBusy(false);
    if (error) {
      recoveryRef.current = false;
      toast.error(ptAuthError(error.message));
      return;
    }
    setOtpEmail(null);
    setOtpCode('');
    setRecovering(true);
    toast.success('Código confirmado. Escolha a nova palavra-passe.');
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = passwordProblem(newPassword);
    if (problem) { toast.error(problem); return; }
    if (newPassword !== confirmNewPassword) { toast.error('As palavras-passe não coincidem.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.updateUser({ password: newPassword, data: { has_password: true } });
      if (error) throw error;
      toast.success('Palavra-passe actualizada.');
      recoveryRef.current = false;
      setRecovering(false);
      await finishLogin(data.user);
    } catch (error) {
      toast.error(error instanceof Error ? ptAuthError(error.message) : 'Não foi possível actualizar a palavra-passe.');
    } finally { setBusy(false); }
  }

  return (
    <main className='luv-auth-page grid min-h-screen bg-background text-foreground lg:grid-cols-[minmax(0,1.05fr)_minmax(440px,0.95fr)]'>
      <aside className='relative hidden min-h-screen overflow-hidden bg-[#111C3B] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16'>
        <Link to='/' search={{}} aria-label='Voltar à página inicial' className='inline-flex w-fit rounded-2xl bg-white px-3 py-2.5 shadow-soft'><Logo size={44} /></Link>
        <div className='relative z-10 max-w-lg'>
          <p className='mb-4 text-xs font-extrabold uppercase tracking-[0.18em] text-[#9AB4FF]'>LUV CONECT · Moçambique</p>
          <h2 className='font-display text-5xl font-extrabold leading-[1.04] tracking-tight xl:text-6xl'>O mundo mais perto de si.</h2>
          <p className='mt-5 max-w-md text-lg leading-relaxed text-white/70'>Descubra alojamentos, compare opções e organize a sua estadia em Moçambique com uma experiência simples e transparente.</p>
          <div className='mt-8 flex flex-wrap gap-2 text-xs font-bold'>
            <span className='rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-white/85'>Pague no hotel</span>
            <span className='rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-white/85'>Preços em MZN</span>
            <span className='rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-white/85'>Hotéis aprovados</span>
          </div>
        </div>
        <div aria-hidden='true' className='pointer-events-none absolute -bottom-24 -right-24 size-[30rem] rounded-full bg-primary/20 blur-3xl' />
        <div aria-hidden='true' className='pointer-events-none absolute right-20 top-1/4 size-24 rounded-full bg-violet/25 blur-2xl' />
        <p className='relative z-10 text-sm text-white/45'>Reservas simples, em qualquer lugar.</p>
      </aside>

      <section className='flex flex-col justify-center px-5 py-10 sm:px-10'>
        <div className='mx-auto w-full max-w-md'>
          <Link to='/' search={{}} className='mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground'>
            <ArrowLeft className='size-4' />Voltar ao início
          </Link>

          <div className='mb-6 flex flex-col items-center text-center lg:hidden'>
            <LogoMark size={64} />
            <p className='mt-3 font-display text-2xl font-extrabold tracking-tight'>LUV <span className='text-primary'>CONECT</span></p>
            <p className='mt-1 text-sm text-muted-foreground'>Entre para reservar e acompanhar as suas reservas.</p>
          </div>

          <div className='rounded-[2rem] border bg-card p-6 shadow-lift sm:p-8'>
            {recovering ? (
              <form onSubmit={saveNewPassword} className='space-y-4'>
                <h1 className='font-display text-3xl font-extrabold tracking-tight'>Nova palavra-passe</h1>
                <label className='block text-sm font-medium'>Nova palavra-passe
                  <input type={showPassword ? 'text' : 'password'} required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={field} autoComplete='new-password' />
                  <span className='mt-1.5 block text-xs text-muted-foreground'>Mínimo de 8 caracteres, com letras e pelo menos um número.</span>
                </label>
                <label className='block text-sm font-medium'>Confirmar nova palavra-passe
                  <input type={showPassword ? 'text' : 'password'} required minLength={8} value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} className={field} autoComplete='new-password' />
                </label>
                <button type='button' onClick={() => setShowPassword((v) => !v)} className='inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline'>
                  {showPassword ? <EyeOff className='size-4' /> : <Eye className='size-4' />}{showPassword ? 'Ocultar' : 'Mostrar'} palavra-passe
                </button>
                <button type='submit' className={primaryBtn} disabled={busy}>{busy ? 'A guardar…' : 'Guardar palavra-passe'}</button>
              </form>
            ) : otpEmail ? (
              <form onSubmit={verifyRecoveryCode} className='space-y-4 text-center'>
                <span className='mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary'><KeyRound className='size-7' /></span>
                <h1 className='font-display text-3xl font-extrabold tracking-tight'>Escreva o código</h1>
                <p className='text-sm leading-relaxed text-muted-foreground'>
                  Se existir uma conta com <strong className='break-all text-foreground'>{otpEmail}</strong>, enviámos-lhe um código por e-mail. Escreva-o abaixo. Veja também a pasta de spam.
                </p>
                <label className='block text-left text-sm font-medium'>Código de recuperação
                  <input
                    inputMode='numeric'
                    autoComplete='one-time-code'
                    pattern='[0-9]*'
                    maxLength={10}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder='000000'
                    className={field + ' text-center font-mono text-2xl tracking-[0.4em]'}
                  />
                </label>
                <button type='submit' className={primaryBtn} disabled={busy || otpCode.length < 6}>{busy ? 'A verificar…' : 'Verificar código'}</button>
                <button type='button' onClick={() => void requestRecoveryCode(otpEmail, true)} disabled={busy || cooldown > 0} className={softBtn + ' font-bold text-primary'}>
                  {cooldown > 0 ? 'Reenviar código em ' + cooldown + ' s' : 'Reenviar código'}
                </button>
                <button type='button' onClick={() => { setOtpEmail(null); setOtpCode(''); }} className='text-sm font-medium text-muted-foreground underline-offset-4 hover:underline'>
                  Voltar a entrar
                </button>
              </form>
            ) : forgot ? (
              <form onSubmit={submitForgot} className='space-y-4 text-center'>
                <span className='mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary'><KeyRound className='size-7' /></span>
                <h1 className='font-display text-3xl font-extrabold tracking-tight'>Recuperar palavra-passe</h1>
                <p className='text-sm leading-relaxed text-muted-foreground'>Escreva o e-mail da sua conta para receber um código.</p>
                <label className='block text-left text-sm font-medium'>E-mail
                  <input type='email' required autoFocus value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} className={field} autoComplete='email' />
                </label>
                <button type='submit' className={primaryBtn} disabled={busy}>{busy ? 'A enviar…' : 'Enviar código'}</button>
                <button type='button' onClick={() => setForgot(false)} className='text-sm font-medium text-muted-foreground underline-offset-4 hover:underline'>
                  Voltar a entrar
                </button>
              </form>
            ) : pendingEmail ? (
              <form onSubmit={verifySignupCode} className='space-y-4 text-center'>
                <span className='mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary'><MailCheck className='size-7' /></span>
                <h1 className='font-display text-3xl font-extrabold tracking-tight'>Confirme o seu e-mail</h1>
                <p className='text-sm leading-relaxed text-muted-foreground'>
                  Escreva abaixo o código enviado para <strong className='break-all text-foreground'>{pendingEmail}</strong> para activar a conta. Se não o encontrar, veja também a pasta de spam.
                </p>
                <label className='block text-left text-sm font-medium'>Código de confirmação
                  <input
                    inputMode='numeric'
                    autoComplete='one-time-code'
                    pattern='[0-9]*'
                    maxLength={10}
                    required
                    autoFocus
                    value={pendingCode}
                    onChange={(e) => setPendingCode(e.target.value.replace(/\D/g, ''))}
                    placeholder='000000'
                    className={field + ' text-center font-mono text-2xl tracking-[0.4em]'}
                  />
                </label>
                <button type='submit' className={primaryBtn} disabled={busy || pendingCode.length < 6}>{busy ? 'A verificar…' : 'Confirmar e entrar'}</button>
                <button type='button' onClick={() => void resendConfirmation()} disabled={busy || cooldown > 0} className={softBtn + ' font-bold text-primary'}>
                  {cooldown > 0 ? 'Reenviar código em ' + cooldown + ' s' : 'Reenviar código'}
                </button>
                <button type='button' onClick={() => { setPendingEmail(null); setPendingCode(''); setMode('register'); }} className='text-sm font-medium text-muted-foreground underline-offset-4 hover:underline'>
                  Usar outro e-mail
                </button>
              </form>
            ) : (
              <>
                <div role='tablist' aria-label='Entrar ou criar conta' className='grid grid-cols-2 gap-1.5 rounded-full bg-muted p-1.5'>
                  {(['login', 'register'] as const).map((m) => (
                    <button
                      key={m}
                      type='button'
                      role='tab'
                      aria-selected={mode === m}
                      onClick={() => setMode(m)}
                      className={cn(
                        'h-10 rounded-full text-sm font-semibold transition',
                        mode === m ? 'bg-card text-primary shadow-soft' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {m === 'login' ? 'Entrar' : 'Criar conta'}
                    </button>
                  ))}
                </div>

                <h1 className='mt-8 font-display text-3xl font-extrabold tracking-tight'>{isRegister ? 'Criar conta' : 'Entrar'}</h1>

                {isRegister && (
                  <label className='mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border bg-muted/40 p-3.5 text-sm leading-relaxed'>
                    <input
                      type='checkbox'
                      checked={accepted}
                      onChange={(e) => setAccepted(e.target.checked)}
                      className='mt-0.5 size-5 shrink-0 accent-[var(--luv-ocean)]'
                    />
                    <span>
                      Li e aceito os <Link to='/termos' target='_blank' rel='noopener' className={legalLink}>Termos de Utilização</Link> e a{' '}
                      <Link to='/privacidade' target='_blank' rel='noopener' className={legalLink}>Política de Privacidade</Link> do LUV CONECT.
                    </span>
                  </label>
                )}

                <button type='button' onClick={signInWithGoogle} disabled={busy || consentMissing} className={(isRegister ? 'mt-4 ' : 'mt-6 ') + softBtn}>
                  <GoogleGlyph />{isRegister ? 'Criar conta com Google' : 'Continuar com Google'}
                </button>

                <div className='my-5 flex items-center gap-3 text-xs text-muted-foreground'>
                  <span className='h-px flex-1 bg-border' /><span>ou com e-mail</span><span className='h-px flex-1 bg-border' />
                </div>

                <form onSubmit={submitEmail} className='space-y-4'>
                  {isRegister && (
                    <>
                      <div className='grid grid-cols-2 gap-3'>
                        <label className='block text-sm font-medium'>Nome
                          <input required minLength={2} maxLength={60} value={firstName} onChange={(e) => setFirstName(e.target.value)} className={field} autoComplete='given-name' />
                        </label>
                        <label className='block text-sm font-medium'>Apelido
                          <input required minLength={2} maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} className={field} autoComplete='family-name' />
                        </label>
                      </div>
                      <label className='block text-sm font-medium'>WhatsApp
                        <input type='tel' inputMode='tel' required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder='84 123 4567' className={field} autoComplete='tel' />
                        <span className='mt-1.5 block text-xs text-muted-foreground'>Número de Moçambique (+258). O hotel usa-o para confirmar a sua reserva.</span>
                      </label>
                    </>
                  )}
                  <label className='block text-sm font-medium'>E-mail
                    <input type='email' required value={email} onChange={(e) => setEmail(e.target.value)} className={field} autoComplete='email' />
                  </label>
                  <label className='block text-sm font-medium'>{isRegister ? 'Escolha uma palavra-passe' : 'Palavra-passe'}
                    <input type={showPassword ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={field} autoComplete={isRegister ? 'new-password' : 'current-password'} />
                    {isRegister && <span className='mt-1.5 block text-xs text-muted-foreground'>Mínimo de 8 caracteres, com letras e pelo menos um número.</span>}
                  </label>
                  {isRegister && (
                    <label className='block text-sm font-medium'>Confirmar palavra-passe
                      <input type={showPassword ? 'text' : 'password'} required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={field} autoComplete='new-password' />
                    </label>
                  )}
                  <button type='button' onClick={() => setShowPassword((v) => !v)} className='inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline'>
                    {showPassword ? <EyeOff className='size-4' /> : <Eye className='size-4' />}{showPassword ? 'Ocultar' : 'Mostrar'} palavra-passe
                  </button>
                  {!isRegister && (
                    <div className='text-right'>
                      <button type='button' onClick={() => { setResetEmail(''); setForgot(true); }} disabled={busy} className='text-sm font-medium text-primary hover:underline'>Esqueci a palavra-passe</button>
                    </div>
                  )}
                  <button type='submit' className={primaryBtn} disabled={busy || consentMissing}>{busy ? 'A processar…' : isRegister ? 'Criar conta' : 'Entrar'}</button>
                  {consentMissing && <p className='text-center text-xs text-muted-foreground'>Marque a caixa dos Termos e da Política de Privacidade para criar a conta.</p>}
                </form>

                <button type='button' className={'mt-5 ' + softBtn + ' font-bold text-primary'} onClick={() => void navigate({ to: '/', search: {} })}>
                  Continuar como convidado
                </button>

                <p className='mt-6 text-center text-xs text-muted-foreground'>
                  Ao {isRegister ? 'criar conta' : 'entrar'}, concorda com os <Link to='/termos' target='_blank' rel='noopener' className={legalLink}>Termos</Link>, a <Link to='/privacidade' target='_blank' rel='noopener' className={legalLink}>Política de Privacidade</Link> e os <Link to='/cookies' target='_blank' rel='noopener' className={legalLink}>Cookies</Link>.
                </p>
              </>
            )}
            {!recovering && <Turnstile round={captchaRound} onToken={storeCaptcha} />}
          </div>
        </div>
      </section>
    </main>
  );
}
