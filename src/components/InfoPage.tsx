import { Link } from '@tanstack/react-router';

export type InfoSection = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

export function InfoPage({ eyebrow, title, intro, updated, sections }: {
  eyebrow: string;
  title: string;
  intro: string;
  updated: string;
  sections: InfoSection[];
}) {
  return (
    <main className='luv-content-page mx-auto w-full max-w-5xl space-y-5 px-4 py-8 pb-28 sm:px-6 md:py-12 md:pb-12'>
      <header className='relative isolate overflow-hidden rounded-[2rem] border bg-hero p-6 shadow-soft sm:p-10'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative'>
          <p className='text-[11px] font-extrabold uppercase tracking-[0.18em] text-primary'>{eyebrow}</p>
          <h1 className='mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl'>{title}</h1>
          <p className='mt-4 max-w-2xl text-base leading-7 text-muted-foreground'>{intro}</p>
          <p className='mt-4 text-xs font-semibold text-muted-foreground'>Última actualização: {updated}</p>
        </div>
      </header>
      <div className='rounded-[2rem] border bg-card p-6 shadow-soft sm:p-10'>
        <div className='space-y-8'>
          {sections.map((section, index) => (
            <section key={section.title} className='space-y-3'>
              <h2 className='font-display text-lg font-extrabold'>{index + 1}. {section.title}</h2>
              {section.paragraphs?.map((paragraph) => <p key={paragraph} className='text-sm leading-7 text-muted-foreground'>{paragraph}</p>)}
              {section.bullets && (
                <ul className='list-disc space-y-2 pl-5 text-sm leading-7 text-muted-foreground'>
                  {section.bullets.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </section>
          ))}
        </div>
        <div className='mt-10 rounded-[1.5rem] border bg-muted/30 p-5 sm:p-6'>
          <p className='text-sm font-semibold'>Precisa de esclarecimentos?</p>
          <p className='mt-1 text-sm text-muted-foreground'>Consulte a página de ajuda ou regresse à pesquisa de hotéis.</p>
          <div className='mt-4 flex flex-wrap gap-3'>
            <Link to='/ajuda' className='inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground'>Centro de ajuda</Link>
            <Link to='/' search={{}} className='inline-flex h-10 items-center rounded-full border bg-card px-5 text-sm font-bold'>Voltar ao início</Link>
          </div>
        </div>
      </div>
      <p className='mx-auto mt-5 max-w-3xl text-center text-xs leading-5 text-muted-foreground'>Este conteúdo é uma informação geral da plataforma. Os documentos devem ser revistos e ajustados aos dados legais e operacionais definitivos da entidade responsável antes da sua publicação como versão final.</p>
    </main>
  );
}
