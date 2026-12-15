// Slides do topo da página inicial. Os textos são curtos de propósito; as fotos vêm de fora
// (hoje, das fotos dos hotéis; mais tarde, das fotos escolhidas na área de administração).

export type HeroBadge = 'pay' | 'price' | 'approved';

export type HeroSlide = {
  id: string;
  title: string;
  accent: string;
  text: string;
  badge: HeroBadge;
  image: string | null;
};

export const HERO_SLIDE_COUNT = 5;

const SLIDE_TEXTS: Omit<HeroSlide, 'image'>[] = [
  { id: 'descubra', title: 'Descubra Moçambique.', accent: 'Fique onde importa.', text: 'Encontre e reserve o seu próximo alojamento.', badge: 'pay' },
  { id: 'estadia', title: 'Tudo para uma estadia', accent: 'sem complicações.', text: 'Compare hotéis, quartos e preços.', badge: 'approved' },
  { id: 'pagar', title: 'Reserve agora,', accent: 'pague no hotel.', text: 'Sem pagar nada antes de chegar.', badge: 'pay' },
  { id: 'perto', title: 'Perto de si,', accent: 'onde precisar.', text: 'Hotéis da sua província, a um toque.', badge: 'price' },
  { id: 'outros', title: 'Reserve para', accent: 'quem quiser.', text: 'Escolha o destino em qualquer província.', badge: 'approved' },
];

/** Junta os textos às fotos disponíveis (sem repetir fotos enquanto houver mais fotos do que slides). */
export function buildHeroSlides(photos: readonly string[]): HeroSlide[] {
  const unique = Array.from(new Set(photos.filter((url) => !!url))).slice(0, HERO_SLIDE_COUNT);
  return SLIDE_TEXTS.map((slide, index) => ({
    ...slide,
    image: unique.length > 0 ? (unique[index % unique.length] ?? null) : null,
  }));
}
