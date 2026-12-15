// Slides do topo da página inicial. Os textos são curtos de propósito. As fotos são as que o
// administrador escolhe em "Fotos de destaque"; se escolher menos de 5, o resto vem das fotos dos hotéis.

export type HeroBadge = 'pay' | 'price' | 'approved';

export type HeroSlide = {
  id: string;
  title: string;
  accent: string;
  text: string;
  badge: HeroBadge;
  image: string | null;
};

export const HERO_MIN_SLIDES = 5;
export const HERO_MAX_SLIDES = 10;

const SLIDE_TEXTS: Omit<HeroSlide, 'id' | 'image'>[] = [
  { title: 'Descubra Moçambique.', accent: 'Fique onde importa.', text: 'Encontre e reserve o seu próximo alojamento.', badge: 'pay' },
  { title: 'Tudo para uma estadia', accent: 'sem complicações.', text: 'Compare hotéis, quartos e preços.', badge: 'approved' },
  { title: 'Reserve agora,', accent: 'pague no hotel.', text: 'Sem pagar nada antes de chegar.', badge: 'pay' },
  { title: 'Perto de si,', accent: 'onde precisar.', text: 'Hotéis da sua província, a um toque.', badge: 'price' },
  { title: 'Reserve para', accent: 'quem quiser.', text: 'Escolha o destino em qualquer província.', badge: 'approved' },
];

const unique = (urls: readonly string[]) => Array.from(new Set(urls.filter((url) => !!url)));

/**
 * `featured` são as fotos escolhidas pelo administrador (por ordem); `fallback` completa até 5 quando
 * foram escolhidas menos. Com 5 a 10 fotos há um slide por foto; os textos repetem-se pela ordem.
 */
export function buildHeroSlides(featured: readonly string[], fallback: readonly string[] = []): HeroSlide[] {
  const chosen = unique(featured).slice(0, HERO_MAX_SLIDES);
  for (const url of unique(fallback)) {
    if (chosen.length >= HERO_MIN_SLIDES) break;
    if (!chosen.includes(url)) chosen.push(url);
  }
  const count = Math.max(HERO_MIN_SLIDES, chosen.length);
  return Array.from({ length: count }, (_, index) => {
    const text = SLIDE_TEXTS[index % SLIDE_TEXTS.length]!;
    return { ...text, id: 'slide-' + index, image: chosen.length > 0 ? (chosen[index % chosen.length] ?? null) : null };
  });
}
