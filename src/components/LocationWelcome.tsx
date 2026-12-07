import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { createLocalStore } from '@/lib/local-store';

const welcomeStore = createLocalStore<boolean>('luvconect:boas-vindas', false, (raw) => raw === true);

type Props = {
  loaded: boolean;
  hasCity: boolean;
  onUseLocation: () => void;
};

export function LocationWelcome({ loaded, hasCity, onUseLocation }: Props) {
  const seen = useSyncExternalStore(welcomeStore.subscribe, welcomeStore.getSnapshot, welcomeStore.getServerSnapshot);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loaded && !hasCity && !seen) setOpen(true);
  }, [loaded, hasCity, seen]);

  function markSeen() {
    welcomeStore.set(true);
    setOpen(false);
  }

  function chooseCity() {
    markSeen();
    document.getElementById('hoteis')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function useLocation() {
    markSeen();
    onUseLocation();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) markSeen();
        else setOpen(true);
      }}
    >
      <DialogContent className='w-[calc(100%-2rem)] rounded-3xl sm:max-w-md'>
        <DialogHeader className='text-left'>
          <DialogTitle className='font-display text-2xl font-extrabold'>Hotéis perto de si</DialogTitle>
          <DialogDescription className='text-sm leading-relaxed'>
            Usamos a sua localização para calcular distâncias, encontrar hotéis próximos e centrar o mapa. Não a guardamos.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className='flex-col gap-2 sm:flex-col sm:space-x-0'>
          <button type='button' onClick={useLocation} className='inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground shadow-soft transition hover:opacity-95'>
            Usar a minha localização
          </button>
          <button type='button' onClick={chooseCity} className='inline-flex h-11 w-full items-center justify-center rounded-full border bg-card px-5 text-sm font-semibold text-foreground transition hover:bg-muted'>
            Escolher uma cidade
          </button>
          <button type='button' onClick={markSeen} className='h-10 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline'>
            Agora não
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
