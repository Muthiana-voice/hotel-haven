import { Link, useRouterState } from '@tanstack/react-router';
import { ArrowRight, CalendarCheck, Compass, Map as MapIcon, Scale, ShieldCheck, UserRound } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { NotificationsLink } from '@/components/NotificationsLink';
import { SideMenu } from '@/components/SideMenu';
import { useAccount } from '@/lib/use-account';
import { compareStore, useCompare } from '@/lib/compare';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const navLink = (active: boolean) =>
  cn(
    'inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition xl:gap-2 xl:px-3.5 xl:text-sm',
    active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  );

export function SiteHeader() {
  const { account } = useAccount();
  const compare = useCompare();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHotelAdmin = account?.role === 'hotel_admin' || account?.role === 'super_admin';
  const isSuperAdmin = account?.role === 'super_admin';

  if (isHotelAdmin) {
    return (
      <header className='luv-site-header sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-xl'>
        <div className='mx-auto flex h-[70px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8'>
          <div className='flex min-w-0 items-center gap-3'>
            <SideMenu />
            <Link to={isSuperAdmin ? '/admin/geral' : '/admin/hotel'} search={{}} aria-label='LUV CONECT — painel administrativo' className='flex shrink-0 items-center'>
              <Logo size={36} />
            </Link>
            <span className='hidden h-8 w-px bg-border sm:block' />
            <span className='hidden text-sm font-bold text-foreground sm:block'>{isSuperAdmin ? 'Administração geral' : 'Gestão do hotel'}</span>
          </div>
          <div className='flex items-center gap-2'>
            <NotificationsLink compact />
            <span className='hidden text-right sm:block'>
              <span className='block max-w-48 truncate text-xs font-bold text-foreground'>{account?.name}</span>
              <span className='block text-[10px] font-medium text-muted-foreground'>{isSuperAdmin ? 'Administrador geral' : 'Administrador do hotel'}</span>
            </span>
            <span aria-hidden='true' className='grid size-9 place-items-center rounded-full bg-primary text-xs font-extrabold text-primary-foreground'>{account?.initials}</span>
            <Link to={isSuperAdmin ? '/admin/geral' : '/admin/hotel'} search={{}} className='hidden rounded-full border bg-card px-4 py-2 text-xs font-bold text-foreground transition hover:bg-muted sm:inline-flex'>
              Painel
            </Link>
          </div>
        </div>
      </header>
    );
  }

  function openCompare() {
    if (compare.length < 2) {
      toast('Seleccione pelo menos 2 hotéis ou quartos para comparar.');
      return;
    }
    compareStore.requestOpen();
  }

  return (
    <header className='luv-site-header sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-xl'>
      <div className='mx-auto flex h-[70px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8'>
        <div className='flex min-w-0 items-center gap-3'>
          <SideMenu />
          <Link to='/' search={{}} aria-label='LUV CONECT — página inicial' className='flex shrink-0 items-center'>
            <Logo size={36} />
          </Link>
        </div>

        <nav aria-label='Navegação principal' className='hidden items-center gap-0.5 md:flex xl:gap-1'>
          <Link to='/' search={{}} className={navLink(pathname === '/' || pathname.startsWith('/hotel/'))}>
            <Compass className='size-4' />Explorar
          </Link>
          <Link to='/mapa' className={navLink(pathname.startsWith('/mapa'))}>
            <MapIcon className='size-4' />Mapa
          </Link>
          <button type='button' onClick={openCompare} className={navLink(false)}>
            <Scale className='size-4' />Comparar
            {compare.length > 0 && <span className='grid min-w-5 place-items-center rounded-full bg-violet px-1.5 text-[10px] font-extrabold leading-5 text-violet-foreground'>{compare.length}</span>}
          </button>
          {account && (
            <Link to='/reservas' className={navLink(pathname.startsWith('/reservas'))}>
              <CalendarCheck className='size-4' />Reservas
            </Link>
          )}
        </nav>

        <div className='flex shrink-0 items-center gap-2'>
          {account && <NotificationsLink compact />}
          {isHotelAdmin && (
            <Link
              to={isSuperAdmin ? '/admin/geral' : '/admin/hotel'}
              className='hidden h-10 items-center gap-2 rounded-full border border-violet/20 bg-violet-soft px-3.5 text-xs font-bold text-violet-ink transition hover:border-violet/40 sm:inline-flex'
            >
              {isSuperAdmin ? <ShieldCheck className='size-4' /> : <Compass className='size-4' />}
              <span className='hidden xl:inline'>{isSuperAdmin ? 'Administração' : 'Painel do hotel'}</span>
              <span className='xl:hidden'>Painel</span>
            </Link>
          )}
          {account ? (
            <Link
              to='/perfil'
              aria-label={'O meu perfil — ' + account.name}
              title={account.name}
              className='inline-flex h-10 items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm font-bold text-foreground shadow-sm transition hover:border-primary/30 hover:shadow-soft'
            >
              <span className='grid size-8 place-items-center rounded-full bg-primary text-xs font-extrabold text-primary-foreground'>{account.initials}</span>
              <span className='hidden max-w-28 truncate sm:inline'>{account.name.split(' ')[0]}</span>
            </Link>
          ) : (
            <Link
              to='/auth'
              className='inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground shadow-soft transition hover:opacity-90'
            >
              <UserRound className='size-4' />
              <span className='hidden sm:inline'>Entrar</span>
              <ArrowRight className='hidden size-3.5 sm:inline' />
            </Link>
          )}
        </div>
      </div>
      <div className='h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent' />
    </header>
  );
}
