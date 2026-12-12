// Travas: as regras inegociáveis do projeto viram teste, para não dependerem só de disciplina.
// Se um destes testes falhar, não afrouxe a regra: corrija o código (ou, se a regra mudou de verdade, mude-a de propósito,
// com a decisão registrada no PR).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

function walk(dir) {
  return readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}${entry.name}`;
    return entry.isDirectory() ? walk(`${path}/`) : [path];
  });
}
const sources = walk('src/').filter((path) => path.endsWith('.js'));
const pages = ['index.html', 'privacy.html'];
const hostsOf = (text) => [...text.matchAll(/https?:\/\/([A-Za-z0-9._-]+)/g)].map((m) => m[1]);

// ---------- 1. Só se fala com o Google ----------

// Quem o app contata ou aponta. Endereço novo exige decisão: acrescente aqui de propósito.
const ALLOWED_HOSTS = new Set([
  'accounts.google.com', 'www.googleapis.com', 'sheets.googleapis.com', 'oauth2.googleapis.com',
  'myaccount.google.com', 'drive.google.com', 'github.com',
  'schemas.openxmlformats.org', // espaços de nomes do .xlsx, não são endereços acessados
]);

test('o código e as páginas só citam os endereços permitidos', () => {
  const found = new Set([...sources, ...pages].flatMap((path) => hostsOf(read(path))));
  const extra = [...found].filter((host) => !ALLOWED_HOSTS.has(host));
  assert.deepEqual(extra, [], `endereço novo no código: ${extra.join(', ')}`);
});

test('o CSP libera só o Google e o próprio site', () => {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(read('index.html'))[1];
  const directive = (name) => (new RegExp(`(?:^|; )${name} ([^;]+)`).exec(csp)?.[1] ?? '').split(' ');
  assert.equal(csp.split(';')[0], "default-src 'none'");
  assert.deepEqual(directive('script-src'), ["'self'", 'https://accounts.google.com/gsi/client']);
  assert.deepEqual(directive('connect-src').sort(), [
    "'self'", 'https://accounts.google.com/gsi/', 'https://oauth2.googleapis.com/revoke',
    'https://sheets.googleapis.com', 'https://www.googleapis.com',
  ]);
  assert.ok(!csp.includes("'unsafe-"), "CSP sem 'unsafe-inline' nem 'unsafe-eval'");
});

test('só o login do Google é script de terceiros', () => {
  for (const page of pages) {
    const scripts = [...read(page).matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
    for (const src of scripts) {
      assert.ok(!/^https?:/.test(src) || src === 'https://accounts.google.com/gsi/client', `${page}: script externo ${src}`);
    }
  }
  assert.ok(!/<link[^>]+href="https?:/.test(read('index.html')), 'sem folha de estilo nem fonte de terceiros');
});

// ---------- 2. Permissão e armazenamento ----------

test('o escopo pedido ao Google é só drive.file', () => {
  const scopes = new Set(sources.flatMap((path) => [...read(path).matchAll(/googleapis\.com\/auth\/[A-Za-z._]+/g)].map((m) => m[0])));
  assert.deepEqual([...scopes], ['googleapis.com/auth/drive.file']);
});

test('o token nunca vai para o armazenamento do navegador', () => {
  const touching = sources.filter((path) => /localStorage|sessionStorage|indexedDB|document\.cookie/.test(read(path)));
  // main.js entrega o armazenamento (atalho da planilha, tema e logo); theme-boot.js lê o tema antes de desenhar a tela.
  assert.deepEqual(touching.sort(), ['src/ui/main.js', 'src/ui/theme-boot.js']);
  for (const path of ['src/auth.js', 'src/http.js', 'src/drive.js']) {
    assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie/.test(read(path)), `${path} não deve guardar nada`);
  }
  assert.ok(!/(?:setItem|storage\.set)[^;\n]*token/i.test(sources.map(read).join('\n')), 'nenhum setItem com token');
});

test('nada de client secret nem refresh token no código', () => {
  const code = sources.map(read).join('\n');
  assert.ok(!/client_secret|refresh_token|clientSecret|refreshToken/i.test(code));
});

test('a interface nunca monta HTML por texto (sem innerHTML, eval ou document.write)', () => {
  for (const path of sources) {
    const code = read(path).replace(/\/\/.*$/gm, '');
    assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function)\b/.test(code), path);
  }
});

// ---------- 3. O que nunca entra no repositório ----------

const tracked = execFileSync('git', ['ls-files'], { cwd: new URL('.', root), encoding: 'utf8' }).split('\n').filter(Boolean);

test('nenhuma planilha, relatório, chave ou nota local está versionado', () => {
  const forbidden = tracked.filter((path) => /\.(xlsx|xlsm|xls|ods|csv|pdf|jks|keystore|sqlite|apk|pem|p12)$/i.test(path)
    || path.startsWith('_local/') || /(^|\/)\.env/.test(path));
  assert.deepEqual(forbidden, []);
});

test('nenhum padrão de segredo nos arquivos versionados', () => {
  // Montados por partes para este arquivo não casar com ele mesmo.
  const patterns = {
    'chave de API do Google': new RegExp('AIza' + '[0-9A-Za-z_-]{35}'),
    'segredo de cliente do Google': new RegExp('GOCSPX' + '-[0-9A-Za-z_-]{10,}'),
    'token de acesso do Google': new RegExp('ya29' + '\\.[0-9A-Za-z_-]{20,}'),
    'chave privada': new RegExp('-----BEGIN [A-Z ]*PRIVATE' + ' KEY-----'),
    'chave da Anthropic': new RegExp('sk-ant' + '-[A-Za-z0-9_-]{20,}'),
    'token do GitHub': new RegExp('gh[pousr]_' + '[A-Za-z0-9]{30,}'),
  };
  const textFiles = tracked.filter((path) => /\.(js|mjs|json|md|html|css|yml|yaml|txt|svg)$/i.test(path) || !path.includes('.'));
  for (const path of textFiles) {
    const text = read(path);
    for (const [name, pattern] of Object.entries(patterns)) assert.ok(!pattern.test(text), `${name} em ${path}`);
  }
});

// ---------- 4. Documentação ----------

test('o CHANGELOG não repete linha dentro de uma versão', () => {
  const sections = read('CHANGELOG.md').split(/^## /m).slice(1);
  for (const section of sections) {
    const [title, ...lines] = section.split('\n');
    const items = lines.map((line) => line.trim()).filter((line) => line.startsWith('- '));
    const repeated = items.filter((line, i) => items.indexOf(line) !== i);
    assert.deepEqual(repeated, [], `linha repetida em "${title}"`);
  }
});
