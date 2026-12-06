import { describe, expect, it } from 'vitest';
import { passwordProblem } from './password';

describe('passwordProblem', () => {
  it('rejeita palavras-passe curtas', () => {
    expect(passwordProblem('abc123')).not.toBeNull();
  });
  it('exige letras e número', () => {
    expect(passwordProblem('somenteletras')).not.toBeNull();
    expect(passwordProblem('12345678')).not.toBeNull();
  });
  it('aceita palavras-passe razoáveis (incluindo acentos)', () => {
    expect(passwordProblem('Hotel2026')).toBeNull();
    expect(passwordProblem('ação12345')).toBeNull();
  });
});
