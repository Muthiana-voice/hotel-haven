import { useEffect, useState } from 'react';
import { BellOff, BellRing, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { disablePush, enablePush, getPushState, type PushState } from '@/lib/push';

// Botão para ativar/desativar os avisos (push) neste dispositivo. Não aparece se as chaves não estiverem configuradas.
export function PushToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void getPushState().then((value) => { if (active) setState(value); });
    return () => { active = false; };
  }, []);

  if (!state) return null;
  if (state === 'not-configured') {
    return <p className='mt-5 rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>As notificações neste dispositivo ainda não estão configuradas. A equipa técnica precisa de configurar a chave pública VAPID no ambiente da aplicação para activar os avisos.</p>;
  }

  async function toggle() {
    setBusy(true);
    try {
      if (state === 'on') {
        await disablePush();
        toast.success('Avisos desativados neste dispositivo.');
      } else {
        await enablePush();
        toast.success('Avisos ativados neste dispositivo.');
      }
      setState(await getPushState());
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Não foi possível alterar os avisos.');
      setState(await getPushState());
    } finally {
      setBusy(false);
    }
  }

  if (state === 'unsupported') {
    return <p className='mt-5 rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>Este navegador não permite avisos. No iPhone, abra o site no Safari, toque em Partilhar e em "Adicionar ao ecrã principal"; depois abra a aplicação instalada e ative os avisos aqui.</p>;
  }
  if (state === 'denied') {
    return <p className='mt-5 rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>Os avisos estão bloqueados neste navegador. Para os receber, permita as notificações deste site nas definições do navegador.</p>;
  }
  return (
    <div className='mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4'>
      <p className='text-sm text-muted-foreground'>{state === 'on' ? 'Avisos ativos neste dispositivo: recebe uma mensagem mesmo com o site fechado.' : 'Receba um aviso no telemóvel ou no navegador quando houver novidades nas reservas.'}</p>
      <Button variant={state === 'on' ? 'outline' : 'default'} className='rounded-full' disabled={busy} onClick={() => void toggle()}>
        {busy ? <Loader2 className='size-4 animate-spin' /> : state === 'on' ? <BellOff className='size-4' /> : <BellRing className='size-4' />}
        {state === 'on' ? 'Desativar avisos' : 'Ativar avisos'}
      </Button>
    </div>
  );
}
