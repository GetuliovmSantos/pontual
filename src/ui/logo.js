// Logo da folha de frequência. O código do Pontual é público e o logo pertence à instituição: ele não vem no app.
// Quem usa escolhe a imagem no próprio aparelho, e ela fica só neste navegador (nunca na planilha nem no repositório).
export const LOGO_KEY = 'pontual.logo';
export const MAX_LOGO_BYTES = 400 * 1024;
export const LOGO_TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/webp']);

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

// Devolve o motivo da recusa, ou null se o arquivo serve.
export function checkLogoFile(file) {
  if (!file) return 'Escolha uma imagem.';
  if (!LOGO_TYPES.includes(file.type)) return 'Use uma imagem PNG, JPG ou WebP.';
  if (file.size > MAX_LOGO_BYTES) return 'A imagem é grande demais. Use uma de até 400 KB.';
  return null;
}

export function readLogo(file, reader = new FileReader()) {
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(file);
  });
}

export function createLogo({ storage }) {
  const read = () => { try { return storage.getItem(LOGO_KEY); } catch { return null; } };
  return {
    // Só devolve algo que seja mesmo uma imagem em data URL: o valor guardado nunca vira outra coisa na página.
    get() {
      const saved = read();
      return saved && DATA_URL.test(saved) ? saved : null;
    },
    // Devolve false se o navegador não deixou guardar (cookies bloqueados, espaço cheio).
    set(dataUrl) {
      if (!DATA_URL.test(dataUrl)) return false;
      try { storage.setItem(LOGO_KEY, dataUrl); return true; } catch { return false; }
    },
    forget() {
      try { storage.removeItem(LOGO_KEY); } catch { /* nada a apagar */ }
    },
  };
}
