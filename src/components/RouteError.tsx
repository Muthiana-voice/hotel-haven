import { useEffect } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { reportClientError } from '@/lib/client-error-report';

// Traduz erros técnicos (por exemplo "TypeError: fetch failed") para uma
// mensagem que o utilizador final consegue perceber.
export function friendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/fetch failed|failed to fetch|networkerror|network request failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(raw)) {
    return 'Não foi possível ligar ao servidor de dados. Verifique a sua ligação e tente novamente dentro de instantes.';
  }
  return 'Ocorreu um erro inesperado ao carregar esta página. Tente novamente.';
}

type Props = {
  error: unknown;
  reset?: () => void;
};

export function RouteError({ error, reset }: Props) {
  const router = useRouter();

  // O detalhe técnico fica na consola e nos logs do servidor, não no ecrã.
  if (typeof console !== 'undefined') console.error('[route-error]', error);
  useEffect(() => {
    reportClientError(error, 'route');
  }, [error]);

  return (
    <div role='alert' className='mx-auto my-16 flex max-w-md flex-col items-center gap-4 px-4 text-center'>
      <h2 className='font-display text-xl font-semibold'>Algo correu mal</h2>
      <p className='text-muted-foreground'>{friendlyErrorMessage(error)}</p>
      <Button
        onClick={() => {
          reset?.();
          void router.invalidate();
        }}
      >
        Tentar novamente
      </Button>
    </div>
  );
}
