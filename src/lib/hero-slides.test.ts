import { describe, expect, it } from 'vitest';
import { HERO_MAX_SLIDES, HERO_MIN_SLIDES, buildHeroSlides } from './hero-slides';

describe('slides do topo', () => {
  it('tem pelo menos 5 slides, mesmo sem fotos', () => {
    const slides = buildHeroSlides([]);
    expect(slides).toHaveLength(HERO_MIN_SLIDES);
    expect(slides.every((slide) => slide.image === null)).toBe(true);
  });

  it('usa as fotos escolhidas pelo administrador, pela ordem, e completa até 5 com as outras', () => {
    const slides = buildHeroSlides(['x', 'y'], ['a', 'x', 'b', 'c', 'd']);
    expect(slides.map((slide) => slide.image)).toEqual(['x', 'y', 'a', 'b', 'c']);
  });

  it('com mais de 5 fotos escolhidas há um slide por foto, até ao máximo', () => {
    const many = Array.from({ length: 14 }, (_, index) => 'f' + index);
    const slides = buildHeroSlides(many.slice(0, 7), many);
    expect(slides).toHaveLength(7);
    expect(buildHeroSlides(many)).toHaveLength(HERO_MAX_SLIDES);
  });

  it('não usa as fotos de reserva quando já há 5 escolhidas', () => {
    const slides = buildHeroSlides(['a', 'b', 'c', 'd', 'e'], ['z']);
    expect(slides.map((slide) => slide.image)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('repete fotos e ignora vazias e duplicadas quando há poucas', () => {
    expect(buildHeroSlides(['a', '', 'a', 'b']).map((slide) => slide.image)).toEqual(['a', 'b', 'a', 'b', 'a']);
  });

  it('cada slide tem um id diferente', () => {
    const ids = buildHeroSlides(Array.from({ length: 8 }, (_, index) => 'f' + index)).map((slide) => slide.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
