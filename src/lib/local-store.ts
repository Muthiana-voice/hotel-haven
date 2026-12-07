// Pequeno armazém no navegador (localStorage) ligado ao React.
// No servidor devolve sempre o valor vazio, para a página renderizar igual em servidor e navegador.

export function createLocalStore<T>(key: string, empty: T, parse: (raw: unknown) => T) {
  const listeners = new Set<() => void>();
  let cache: T | undefined;

  function read(): T {
    if (cache !== undefined) return cache;
    let value = empty;
    try {
      if (typeof window !== 'undefined') {
        const raw = window.localStorage.getItem(key);
        if (raw) value = parse(JSON.parse(raw));
      }
    } catch {
      value = empty;
    }
    cache = value;
    return value;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: read,
    getServerSnapshot: () => empty,
    set(next: T) {
      cache = next;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Sem espaço ou modo privado: a lista continua a funcionar até fechar a página.
      }
      listeners.forEach((listener) => listener());
    },
  };
}
