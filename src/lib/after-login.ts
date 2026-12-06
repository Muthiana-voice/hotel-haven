import { useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { User } from '@supabase/supabase-js';
import { useGoToPanel } from '@/lib/auth';
import { loadAccount } from '@/lib/use-account';

/**
 * Depois de entrar (e-mail ou Google): hóspedes sem contacto completo (ou sem palavra-passe,
 * no caso do Google) vão primeiro a /completar-perfil; os outros vão ao painel do seu cargo.
 */
export function useAfterLogin() {
  const navigate = useNavigate();
  const goToPanel = useGoToPanel();
  return useCallback(
    async (user: User | null | undefined, next?: string) => {
      if (!user) {
        await goToPanel(null);
        return;
      }
      const account = await loadAccount(user);
      if (account.needsProfile) {
        await navigate({ to: '/completar-perfil', search: { next }, replace: true });
        return;
      }
      await goToPanel(account.role);
    },
    [navigate, goToPanel],
  );
}
