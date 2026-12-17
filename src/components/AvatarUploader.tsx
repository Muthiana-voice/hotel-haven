import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { AVATAR_SIZE_PX, avatarObjectPath, isOwnAvatarPath, validateAvatarFile } from "@/lib/avatar";
import { avatarUrl } from "@/lib/avatar-url";

type Props = { userId: string; initials: string; onChanged?: () => void };

// Corta ao centro, em quadrado, e reduz: a foto enviada fica pequena e sem dados escondidos.
async function resizeToSquare(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE_PX;
  canvas.height = AVATAR_SIZE_PX;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não conseguiu preparar a foto.");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("Não foi possível preparar a foto.");
  return blob;
}

/** Foto de perfil da própria conta: carregar, trocar e remover. */
export function AvatarUploader({ userId, initials, onChanged }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.from("profiles").select("avatar_path").eq("id", userId).maybeSingle().then(({ data }) => {
      if (active) setPath(isOwnAvatarPath(data?.avatar_path, userId) ? data.avatar_path : null);
    });
    return () => { active = false; };
  }, [userId]);

  async function removeOld(oldPath: string | null) {
    if (isOwnAvatarPath(oldPath, userId)) await supabase.storage.from("avatars").remove([oldPath]);
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    const problem = validateAvatarFile(file);
    if (problem) { toast.error(problem); return; }
    setBusy(true);
    try {
      const blob = await resizeToSquare(file);
      const nextPath = avatarObjectPath(userId, blob.type, Date.now());
      const upload = await supabase.storage.from("avatars").upload(nextPath, blob, { contentType: blob.type, upsert: false });
      if (upload.error) throw new Error(upload.error.message);
      const update = await supabase.from("profiles").update({ avatar_path: nextPath }).eq("id", userId);
      if (update.error) {
        await removeOld(nextPath);
        throw new Error(update.error.message);
      }
      await removeOld(path);
      setPath(nextPath);
      onChanged?.();
      toast.success("Foto de perfil actualizada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível guardar a foto.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const update = await supabase.from("profiles").update({ avatar_path: null }).eq("id", userId);
      if (update.error) throw new Error(update.error.message);
      await removeOld(path);
      setPath(null);
      onChanged?.();
      toast.success("Foto de perfil removida.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover a foto.");
    } finally {
      setBusy(false);
    }
  }

  const url = avatarUrl(path);
  return (
    <div className="flex flex-col items-center gap-3">
      {url ? (
        <img src={url} alt="A sua foto de perfil" className="size-20 rounded-[1.6rem] border-4 border-card object-cover shadow-lift" />
      ) : (
        <span className="grid size-20 place-items-center rounded-[1.6rem] border-4 border-card bg-primary text-2xl font-extrabold text-primary-foreground shadow-lift">{initials}</span>
      )}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Escolher foto de perfil" onChange={(event) => void choose(event.target.files?.[0])} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" className="h-10 rounded-full" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
          {url ? "Trocar foto" : "Adicionar foto"}
        </Button>
        {url && (
          <Button type="button" variant="ghost" size="sm" className="h-10 rounded-full text-muted-foreground" disabled={busy} onClick={() => void remove()} aria-label="Remover foto de perfil">
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
