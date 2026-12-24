/** "Q W alternar · ESC salir" → cada tecla en su tapita y al lado qué hace. */
export const keyHints = (s: string): string =>
  s.split(' · ').map((h) => `<span>${h.replace(/^(?:(?:[A-ZÑ]+|[←→↑↓])(?= |$) ?)+/, (k) => k.trim().split(' ').map((x) => `<kbd>${x}</kbd>`).join(''))}</span>`).join('');
