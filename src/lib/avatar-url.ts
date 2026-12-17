import { supabase } from "@/integrations/supabase/client";

/** Endereço público da foto de perfil (ou null quando a conta não tem foto). */
export function avatarUrl(path: string | null | undefined): string | null {
  return path ? supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl : null;
}
