import { useState } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { Bell, Building2, CalendarCheck, ChevronDown, CircleHelp, Compass, LogIn, LogOut, Map as MapIcon, MapPin, Menu, Scale, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Logo } from '@/components/Logo';
import { compareStore, useCompare } from '@/lib/compare';
import { useSignOut } from '@/lib/auth';
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';
import { provinceSlug } from '@/lib/province-page';
import { ROLE_LABEL, useAccount } from '@/lib/use-account';
import { cn } from '@/lib/utils';

const row = 'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition hover:bg-muted';
const rowActive = 'bg-primary/10 text-primary';

/** Menu lateral esquerdo: abre com o botão ☰ do cabeçalho, em telemóvel e em computador. */
export function SideMenu() {
  const [open, setOpen] = useState(false);
  const [provincesOpen, setProvincesOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const compare = useCompare();
  const { account } = useAccount();
  const signOut = useSignOut();
  const close = () => setOpen(false);
  const isHotelAdmin = account?.role === 'hotel_admin' || account?.role === 'super_admin';
  const isSuperAdmin = account?.role === 'super_admin';

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type='button' aria-label='Abrir o menu' className='grid size-10 shrink-0 place-items-center rounded-full border bg-card text-foreground transition hover:bg-muted'>
          <Menu className='size-5' />
        </button>
      </SheetTrigger>
      <SheetContent side='left' className='flex w-[min(88vw,22rem)] flex-col gap-0 overflow-y-auto p-0'>
        <SheetHeader className='gap-3 border-b p-5 text-left'>
          <SheetTitle className='sr-only'>Menu</SheetTitle>
          <SheetDescription className='sr-only'>Navegação do LUV CONECT</SheetDescription>
          <Logo tagline />
          {account ? (
            <div className='flex items-center gap-3 rounded-2xl bg-secondary p-3'>
              <span className='grid size-11 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground'>{account.initials}</span>
              <div className='min-w-0'>
                <p className='truncate text-sm font-bold'>{account.name}</p>
                {account.role && <p className='mt-0.5 text-[11px] font-medium text-violet-ink'>{ROLE_LABEL[account.role]}</p>}
              </div>
            </div>
          ) : (
            <Button asChild className='h-11 rounded-full' onClick={close}>
              <Link to='/auth'><LogIn className='size-4' />Entrar ou criar conta</Link>
            </Button>
          )}
        </SheetHeader>

        {isHotelAdmin ? (
          <nav aria-label='Menu de administração' className='flex-1 space-y-1 p-3'>
            <Link to='/notificacoes' onClick={close} className={cn(row, pathname.startsWith('/notificacoes') && rowActive)}><Bell className='size-5' />Notificações</Link>
            <Link
              to={isSuperAdmin ? '/admin/geral' : '/admin/hotel'}
              search={{}}
              onClick={close}
              className={cn(row, rowActive)}
            >
              {isSuperAdmin ? <ShieldCheck className='size-5' /> : <Building2 className='size-5' />}
              {isSuperAdmin ? 'Painel de administração' : 'Painel do meu hotel'}
            </Link>
            <p className='px-3 pt-3 text-xs leading-relaxed text-muted-foreground'>
              Área reservada. As opções de pesquisa e reserva de alojamentos não estão disponíveis nesta conta.
            </p>
          </nav>
        ) : (
          <nav aria-label='Menu lateral' className='flex-1 space-y-1 p-3'>
            <Link to='/' search={{}} onClick={close} className={cn(row, pathname === '/' && rowActive)}>
              <Compass className='size-5' />Início
            </Link>
  
            <Collapsible open={provincesOpen} onOpenChange={setProvincesOpen}>
              <CollapsibleTrigger className={cn(row, pathname.startsWith('/provincia') && rowActive)}>
                <MapPin className='size-5' />Hotéis por província
                <ChevronDown className={cn('ml-auto size-4 transition-transform', provincesOpen && 'rotate-180')} />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className='ml-5 space-y-0.5 border-l pl-3 pt-1'>
                  {MOZAMBIQUE_PROVINCES.map((province) => (
                    <li key={province}>
                      <Link
                        to='/provincia/$slug'
                        params={{ slug: provinceSlug(province) }}
                        onClick={close}
                        className='flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground'
                      >
                        {province}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
  
            <Link to='/mapa' onClick={close} className={cn(row, pathname.startsWith('/mapa') && rowActive)}>
              <MapIcon className='size-5' />Mapa de hotéis
            </Link>
            <button
              type='button'
              className={row}
              onClick={() => {
                close();
                if (compare.length < 2) toast('Marque pelo menos 2 hotéis ou quartos para comparar.');
                else compareStore.requestOpen();
              }}
            >
              <Scale className='size-5' />Comparar{compare.length > 0 ? ' (' + compare.length + ')' : ''}
            </button>
            <Link to='/notificacoes' onClick={close} className={cn(row, pathname.startsWith('/notificacoes') && rowActive)}><Bell className='size-5' />Notificações</Link>
            <Link to='/reservas' onClick={close} className={cn(row, pathname.startsWith('/reservas') && rowActive)}>
              <CalendarCheck className='size-5' />As minhas reservas
            </Link>
            <Link to='/ajuda' onClick={close} className={cn(row, pathname.startsWith('/ajuda') && rowActive)}>
              <CircleHelp className='size-5' />Ajuda e contactos
            </Link>
          </nav>
        )}

        <div className='space-y-2 border-t p-4'>

          {account && (
            <Button type='button' variant='outline' className='h-11 w-full rounded-full' onClick={() => { close(); void signOut(); }}>
              <LogOut className='size-4' />Terminar sessão
            </Button>
          )}
          {!isHotelAdmin && (
            <p className='flex flex-wrap justify-center gap-x-3 pt-1 text-xs text-muted-foreground'>
              <Link to='/termos' onClick={close} className='underline-offset-4 hover:underline'>Termos</Link>
              <Link to='/privacidade' onClick={close} className='underline-offset-4 hover:underline'>Privacidade</Link>
              <span>PT · MZN</span>
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
