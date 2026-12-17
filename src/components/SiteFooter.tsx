import { Link } from '@tanstack/react-router';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { Logo } from '@/components/Logo';

const links = [
  { to: '/termos' as const, label: 'Termos de utilização' },
  { to: '/privacidade' as const, label: 'Privacidade' },
  { to: '/cookies' as const, label: 'Cookies' },
  { to: '/ajuda' as const, label: 'Ajuda e apoio' },
];

export function SiteFooter() {
  return (
    <footer className='luv-site-footer mt-auto border-t border-white/10 bg-[#111C3B] px-4 pb-28 pt-10 text-white/75 md:px-6 md:pb-10'>
      <div className='mx-auto max-w-[1440px]'>
        <div className='grid gap-10 md:grid-cols-[1.2fr_1fr] md:items-start'>
          <div>
            <Link to='/' search={{}} aria-label='LUV CONECT — início' className='inline-flex rounded-xl bg-white px-3 py-2'>
              <Logo size={34} />
            </Link>
            <p className='mt-4 max-w-md text-sm leading-relaxed text-white/65'>
              Descubra, compare e reserve alojamentos em Moçambique. Uma forma mais simples de encontrar o lugar certo para a sua próxima viagem.
            </p>
            <p className='mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80'>
              <MapPin className='size-3.5 text-[#9AB4FF]' />Moçambique · Preços em MZN
            </p>
          </div>
          <div className='md:justify-self-end'>
            <p className='text-xs font-extrabold uppercase tracking-[0.16em] text-[#9AB4FF]'>Informação e apoio</p>
            <nav aria-label='Informações e apoio' className='mt-4 grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-6'>
              {links.map((link) => (
                <Link key={link.to} to={link.to} className='group inline-flex items-center gap-1 text-sm font-semibold text-white/75 transition hover:text-white'>
                  {link.label}<ArrowUpRight className='size-3 opacity-0 transition group-hover:opacity-100' />
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <div className='mt-9 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between'>
          <p>© {new Date().getFullYear()} LUV CONECT. Todos os direitos reservados.</p>
          <p>O mundo mais perto de si.</p>
        </div>
      </div>
    </footer>
  );
}
