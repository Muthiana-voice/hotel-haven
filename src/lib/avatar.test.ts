import { describe, expect, it } from 'vitest';
import { AVATAR_INPUT_MAX_BYTES, avatarExtension, avatarObjectPath, isOwnAvatarPath, validateAvatarFile } from './avatar';

const USER = '3f2a8c1e-9b7d-4c55-8a10-5e2d7b9c4f61';

describe('foto de perfil', () => {
  it('aceita JPG, PNG e WebP até 8 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateAvatarFile({ type, size: 1000 })).toBeNull();
    }
    expect(validateAvatarFile({ type: 'image/png', size: AVATAR_INPUT_MAX_BYTES })).toBeNull();
  });

  it('recusa outros tipos, ficheiros vazios e demasiado grandes', () => {
    expect(validateAvatarFile({ type: 'image/gif', size: 1000 })).toMatch(/JPG, PNG ou WebP/);
    expect(validateAvatarFile({ type: 'image/svg+xml', size: 1000 })).not.toBeNull();
    expect(validateAvatarFile({ type: 'application/pdf', size: 1000 })).not.toBeNull();
    expect(validateAvatarFile({ type: 'image/png', size: 0 })).toMatch(/vazio/);
    expect(validateAvatarFile({ type: 'image/png', size: AVATAR_INPUT_MAX_BYTES + 1 })).toMatch(/8 MB/);
  });

  it('escolhe a extensão pelo tipo', () => {
    expect(avatarExtension('image/webp')).toBe('webp');
    expect(avatarExtension('image/png')).toBe('png');
    expect(avatarExtension('image/jpeg')).toBe('jpg');
  });

  it('o caminho gerado está na pasta da conta e cumpre o formato exigido pela base de dados', () => {
    const path = avatarObjectPath(USER, 'image/webp', 1765800000000);
    expect(path).toBe(USER + '/avatar-1765800000000.webp');
    expect(path).toMatch(/^[0-9a-fA-F-]{36}\/[A-Za-z0-9._-]{1,80}$/);
    expect(isOwnAvatarPath(path, USER)).toBe(true);
  });

  it('não aceita caminhos de outra conta nem inválidos', () => {
    expect(isOwnAvatarPath(USER + '/avatar-1.webp', '00000000-0000-4000-8000-000000000000')).toBe(false);
    expect(isOwnAvatarPath(USER + '/../x.webp', USER)).toBe(false);
    expect(isOwnAvatarPath(null, USER)).toBe(false);
    expect(isOwnAvatarPath('', USER)).toBe(false);
  });
});
