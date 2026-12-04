// Descobre se saiu uma versão nova do app e baixa os arquivos dela. Sem DOM.
export const VERSION_FILE = 'src/config.js';

export const parseVersion = (text) => /export const APP_VERSION = '([^']+)'/.exec(text)?.[1] ?? null;

// null quando não deu para saber (sem rede, arquivo estranho): nesse caso o app não avisa nada.
export async function latestVersion(fetchFn) {
  try {
    const response = await fetchFn(VERSION_FILE, { cache: 'no-store' });
    return response.ok ? parseVersion(await response.text()) : null;
  } catch {
    return null;
  }
}

// Qualquer versão publicada diferente da que está rodando conta como nova.
export const isNewer = (running, latest) => Boolean(latest) && latest !== running;

// onUpdate é chamado uma única vez; depois disso não há por que continuar perguntando.
export function createUpdateWatch({ fetchFn, running, onUpdate }) {
  let found = false;
  return {
    async check() {
      if (found) return;
      const latest = await latestVersion(fetchFn);
      if (found || !isNewer(running, latest)) return;
      found = true;
      onUpdate(latest);
    },
  };
}

// Dos arquivos que o navegador carregou, só os do próprio app (nada do Google).
export function ownFiles(urls, base) {
  const folders = ['src/', 'assets/'].map((folder) => new URL(folder, base).href);
  const own = urls.filter((url) => folders.some((folder) => url.startsWith(folder)));
  return [...new Set([...own, new URL(VERSION_FILE, base).href])];
}

// O GitHub Pages deixa o navegador guardar os arquivos por 10 minutos: baixar tudo de novo antes de recarregar
// evita misturar a versão velha com a nova.
export async function refreshFiles(urls, fetchFn) {
  await Promise.all(urls.map(async (url) => {
    const response = await fetchFn(url, { cache: 'reload' });
    if (!response.ok) throw new Error(`Falha ao baixar ${url}`);
    await response.arrayBuffer();
  }));
}
