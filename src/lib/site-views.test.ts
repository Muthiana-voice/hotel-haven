import { describe, expect, it } from 'vitest';
import { VIEW_DEDUPE_MS, shouldSendView, viewTargetForPath } from './site-views';

describe('visualizações do site', () => {
  it('conta a página inicial, as províncias e os hotéis', () => {
    expect(viewTargetForPath('/')).toEqual({ kind: 'home', key: null });
    expect(viewTargetForPath('/provincia/sofala')).toEqual({ kind: 'province', key: 'sofala' });
    expect(viewTargetForPath('/hotel/3f2a-9b')).toEqual({ kind: 'hotel', key: '3f2a-9b' });
    expect(viewTargetForPath('/provincia/sofala/')).toEqual({ kind: 'province', key: 'sofala' });
  });

  it('não conta administração, perfil, login nem outras páginas', () => {
    for (const path of ['/admin/geral', '/admin/hotel', '/perfil', '/auth', '/auth/callback', '/reservas', '/mapa', '/hotel', '/provincia', '/hotel/a/b']) {
      expect(viewTargetForPath(path)).toBeNull();
    }
  });

  it('não envia a mesma página duas vezes em 30 minutos, mas envia depois', () => {
    const sent: Record<string, number> = {};
    const home = { kind: 'home' as const, key: null };
    expect(shouldSendView(sent, home, 1000)).toBe(true);
    expect(shouldSendView(sent, home, 1000 + VIEW_DEDUPE_MS - 1)).toBe(false);
    expect(shouldSendView(sent, home, 1000 + VIEW_DEDUPE_MS)).toBe(true);
  });

  it('páginas diferentes contam à parte', () => {
    const sent: Record<string, number> = {};
    expect(shouldSendView(sent, { kind: 'province', key: 'gaza' }, 0)).toBe(true);
    expect(shouldSendView(sent, { kind: 'province', key: 'tete' }, 1)).toBe(true);
    expect(shouldSendView(sent, { kind: 'hotel', key: 'gaza' }, 2)).toBe(true);
    expect(shouldSendView(sent, { kind: 'province', key: 'gaza' }, 3)).toBe(false);
  });
});
