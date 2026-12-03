// Barra o PR que muda o app sem subir a versão. Uso: node scripts/check-version.mjs origin/main
// Só confere arquivos que o usuário recebe (src/, assets/, index.html, privacy.html); docs, testes e CI não exigem versão nova.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const APP_FILES = /^(src\/|assets\/|index\.html$|privacy\.html$)/;
const versionOf = (text) => /export const APP_VERSION = '([^']+)'/.exec(text)?.[1] ?? null;

export const changedAppFiles = (files) => files.filter((file) => APP_FILES.test(file));

// Devolve { ok, message }.
export function checkVersion({ changedFiles, baseConfig, currentConfig }) {
  const touched = changedAppFiles(changedFiles);
  if (touched.length === 0) return { ok: true, message: 'Nenhum arquivo do app mudou: a versão não precisa subir.' };
  const [before, current] = [versionOf(baseConfig), versionOf(currentConfig)];
  if (!current) return { ok: false, message: 'Não achei APP_VERSION em src/config.js.' };
  if (before === current) {
    return {
      ok: false,
      message: `O app mudou (${touched.length} arquivo(s), por exemplo ${touched[0]}), mas a versão continua ${current}.\n`
        + 'Suba APP_VERSION e APP_UPDATED em src/config.js e a "version" do package.json (ex.: 0.1.0-beta.2), '
        + 'para o rodapé do app mostrar que a tela é a nova.',
    };
  }
  return { ok: true, message: `Versão atualizada: ${before ?? '(nenhuma)'} para ${current}.` };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.argv[2] ?? 'origin/main';
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const changedFiles = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
  const result = checkVersion({
    changedFiles,
    baseConfig: git('show', `${base}:src/config.js`),
    currentConfig: readFileSync('src/config.js', 'utf8'),
  });
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}
