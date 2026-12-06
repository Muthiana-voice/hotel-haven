// Fotos dos hotéis: as do Unsplash vêm em tamanho original (vários MB) se não lhes
// dissermos o tamanho. Aqui pedimos só a largura de que o ecrã precisa.
// URLs de outros sítios (por exemplo o Supabase Storage) não são alterados.

const UNSPLASH_HOST = 'images.unsplash.com';

export function optimizeImageUrl(url: string | null | undefined, width = 800): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== UNSPLASH_HOST) return url;
    parsed.searchParams.set('w', String(Math.max(100, Math.round(width))));
    parsed.searchParams.set('auto', 'format');
    parsed.searchParams.set('q', '70');
    return parsed.toString();
  } catch {
    return url;
  }
}
