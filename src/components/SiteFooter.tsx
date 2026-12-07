import { Link } from '@tanstack/react-router';

const links = [
  { to: '/termos' as const, label: 'Termos de utilização' },
  { to: '/privacidade' as const, label: 'Privacidade' },
  { to: '/cookies' as const, label: 'Cookies' },
  { to: '/ajuda' as const, label: 'Ajuda e apoio' },
];

export function SiteFooter() {
  return (
    <footer className='mt-8 border-t bg-card/50 px-4 pb-28 pt-8 text-sm text-muted-foreground md:px-6 md:pb-8'>
      <div className='mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <Link to='/' search={{}} className='font-display font-extrabold tracking-[0.15em] text-foreground'>LUV CONECT</Link>
          <p className='mt-1 text-xs'>O mundo mais perto de si.</p>
          <p className='mt-3 text-xs'>© {new Date().getFullYear()} LUV CONECT · Reservas de hotéis em Moçambique</p>
        </div>
        <nav aria-label='Informações e apoio' className='flex flex-wrap gap-x-5 gap-y-3 sm:justify-end'>
          {links.map((link) => (
            <Link key={link.to} to={link.to} className='font-semibold transition-colors hover:text-primary'>{link.label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
