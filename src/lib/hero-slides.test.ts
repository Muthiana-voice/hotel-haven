import { describe, expect, it } from 'vitest';
import { HERO_SLIDE_COUNT, buildHeroSlides } from './hero-slides';

describe('slides do topo', () => {
  it('tem 5 slides, mesmo sem fotos', () => {
    const slides = buildHeroSlides([]);
    expect(slides).toHaveLength(HERO_SLIDE_COUNT);
    expect(slides.every((slide) => slide.image === null)).toBe(true);
  });

  it('usa uma foto diferente por slide quando há fotos suficientes', () => {
    const photos = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    expect(buildHeroSlides(photos).map((slide) => slide.image)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('repete as fotos quando há menos de 5 e ignora duplicadas e vazias', () => {
    const slides = buildHeroSlides(['a', '', 'a', 'b']);
    expect(slides.map((slide) => slide.image)).toEqual(['a', 'b', 'a', 'b', 'a']);
  });
});
