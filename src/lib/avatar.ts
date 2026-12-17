// Foto de perfil: validação e nome do ficheiro. O envio e o redimensionamento ficam no componente.

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** Limite da foto escolhida; antes de enviar é redimensionada para um quadrado pequeno. */
export const AVATAR_INPUT_MAX_BYTES = 8 * 1024 * 1024;
export const AVATAR_SIZE_PX = 320;

export function validateAvatarFile(file: { type: string; size: number }): string | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) return 'Use uma foto JPG, PNG ou WebP.';
  if (file.size <= 0) return 'O ficheiro está vazio.';
  if (file.size > AVATAR_INPUT_MAX_BYTES) return 'A foto é demasiado grande (máximo 8 MB).';
  return null;
}

export function avatarExtension(mime: string): 'webp' | 'png' | 'jpg' {
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

/** Caminho no bucket: <id da conta>/avatar-<hora>.<ext> (a base de dados só aceita este formato). */
export function avatarObjectPath(userId: string, mime: string, now: number): string {
  return userId + '/avatar-' + now + '.' + avatarExtension(mime);
}

export function isOwnAvatarPath(path: string | null | undefined, userId: string): path is string {
  return !!path && path.startsWith(userId + '/') && /^[0-9a-fA-F-]{36}\/[A-Za-z0-9._-]{1,80}$/.test(path);
}
