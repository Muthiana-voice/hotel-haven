import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';

// A província escolhida fica guardada no browser. "auto" vem da localização do dispositivo
// e é recalculada em cada visita; "manual" vem do perfil (ou de quem abriu uma província)
// e tem sempre prioridade sobre a localização.
export const PROVINCE_SELECTION_KEY = 'luvconect:province-selection';
export const ALL_COUNTRY = 'Todo o país';

export type ProvinceSource = 'manual' | 'auto';
/** province vazio significa "Todo o país". */
export type ProvinceSelection = { province: string; source: ProvinceSource };

export function parseProvinceSelection(raw: string | null): ProvinceSelection | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { province?: unknown; source?: unknown };
    if (saved.source !== 'manual' && saved.source !== 'auto') return null;
    if (saved.province === ALL_COUNTRY) return { province: '', source: saved.source };
    if (typeof saved.province === 'string' && (MOZAMBIQUE_PROVINCES as readonly string[]).includes(saved.province)) {
      return { province: saved.province, source: saved.source };
    }
    return null;
  } catch {
    return null;
  }
}

export function serializeProvinceSelection(selection: ProvinceSelection): string {
  return JSON.stringify({ province: selection.province || ALL_COUNTRY, source: selection.source });
}

export function readProvinceSelection(): ProvinceSelection | null {
  try {
    return parseProvinceSelection(window.localStorage.getItem(PROVINCE_SELECTION_KEY));
  } catch {
    return null;
  }
}

export function saveProvinceSelection(selection: ProvinceSelection): void {
  try {
    window.localStorage.setItem(PROVINCE_SELECTION_KEY, serializeProvinceSelection(selection));
  } catch {
    /* armazenamento opcional */
  }
}

export function clearProvinceSelection(): void {
  try {
    window.localStorage.removeItem(PROVINCE_SELECTION_KEY);
  } catch {
    /* armazenamento opcional */
  }
}
