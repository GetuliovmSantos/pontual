// Tema claro, escuro ou automático (o do aparelho). A escolha fica só neste navegador.
export const THEME_KEY = 'pontual.theme';
export const THEMES = Object.freeze([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]);

export function createTheme({ storage, root }) {
  const read = () => { try { return storage.getItem(THEME_KEY); } catch { return null; } };
  const write = (value) => {
    try {
      if (value === 'auto') storage.removeItem(THEME_KEY);
      else storage.setItem(THEME_KEY, value);
    } catch { /* a escolha vale só até recarregar */ }
  };

  return {
    get() {
      const saved = read();
      return saved === 'light' || saved === 'dark' ? saved : 'auto';
    },
    set(value) {
      if (!THEMES.some(([id]) => id === value)) return;
      write(value);
      if (value === 'auto') delete root.dataset.theme;
      else root.dataset.theme = value;
    },
    // Apaga a escolha deste navegador e volta ao automático.
    forget() {
      write('auto');
      delete root.dataset.theme;
    },
  };
}
