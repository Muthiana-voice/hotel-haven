import { useEffect, useState } from 'react';
import './color-cord.css';

// Cada puxão no fio passa à cor seguinte. A primeira é a cor normal do LUV CONECT.
const COLORS = [
  { id: 'oceano', name: 'verde-oceano' },
  { id: 'ouro', name: 'dourado' },
  { id: 'azul', name: 'azul' },
  { id: 'rosa', name: 'rosa' },
  { id: 'verde', name: 'verde' },
  { id: 'prata', name: 'prateado' },
];
const STORAGE_KEY = 'luv-cor-entrada';

export function ColorCord() {
  const [index, setIndex] = useState(0);
  const [pulls, setPulls] = useState(0);

  // A escolha fica guardada neste navegador.
  useEffect(() => {
    try {
      const saved = COLORS.findIndex((color) => color.id === window.localStorage.getItem(STORAGE_KEY));
      if (saved > 0) setIndex(saved);
    } catch {
      // Sem armazenamento: fica a cor normal.
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset['lamp'] = COLORS[index]?.id ?? 'oceano';
    return () => { delete document.documentElement.dataset['lamp']; };
  }, [index]);

  function pull() {
    const next = (index + 1) % COLORS.length;
    setIndex(next);
    setPulls((count) => count + 1);
    try {
      window.localStorage.setItem(STORAGE_KEY, COLORS[next]?.id ?? 'oceano');
    } catch {
      // Sem armazenamento: a cor vale só nesta visita.
    }
  }

  const nextName = COLORS[(index + 1) % COLORS.length]?.name;

  return (
    <button type='button' onClick={pull} className='color-cord' aria-label={'Mudar a cor para ' + nextName} title='Puxe para mudar a cor'>
      {/* A key reinicia a animação em cada puxão. */}
      <span key={pulls} className={pulls ? 'color-cord-line is-pulled' : 'color-cord-line'} aria-hidden='true'>
        <span className='color-cord-knob' />
      </span>
    </button>
  );
}
