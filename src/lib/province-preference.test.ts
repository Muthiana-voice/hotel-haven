import { describe, expect, it } from 'vitest';
import { parseProvinceSelection, serializeProvinceSelection } from './province-preference';

describe('preferência de província', () => {
  it('lê uma escolha manual de uma província válida', () => {
    expect(parseProvinceSelection('{"province":"Sofala","source":"manual"}')).toEqual({ province: 'Sofala', source: 'manual' });
  });

  it('lê uma província detectada automaticamente', () => {
    expect(parseProvinceSelection('{"province":"Gaza","source":"auto"}')).toEqual({ province: 'Gaza', source: 'auto' });
  });

  it('"Todo o país" fica como província vazia', () => {
    expect(parseProvinceSelection('{"province":"Todo o país","source":"manual"}')).toEqual({ province: '', source: 'manual' });
  });

  it('ignora valores antigos (fallback), inválidos ou províncias desconhecidas', () => {
    expect(parseProvinceSelection('{"province":"Todo o país","source":"fallback"}')).toBeNull();
    expect(parseProvinceSelection('{"province":"Atlântida","source":"manual"}')).toBeNull();
    expect(parseProvinceSelection('lixo')).toBeNull();
    expect(parseProvinceSelection(null)).toBeNull();
  });

  it('guarda e volta a ler o mesmo valor', () => {
    const original = { province: 'Tete', source: 'manual' as const };
    expect(parseProvinceSelection(serializeProvinceSelection(original))).toEqual(original);
    const all = { province: '', source: 'auto' as const };
    expect(parseProvinceSelection(serializeProvinceSelection(all))).toEqual(all);
  });
});
