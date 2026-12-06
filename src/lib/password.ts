export const PASSWORD_MIN_LENGTH = 8;

/** Devolve a mensagem do problema, ou null se a palavra-passe for aceitável. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return 'A palavra-passe deve ter pelo menos ' + PASSWORD_MIN_LENGTH + ' caracteres.';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Use letras e pelo menos um número na palavra-passe.';
  return null;
}
