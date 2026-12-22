import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Lê os pares "light-dark(claro, escuro)" de tokens.css.
const css = readFileSync(new URL('../assets/css/tokens.css', import.meta.url), 'utf8');
const tokens = {};
for (const [, name, light, dark] of css.matchAll(/--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi)) {
  tokens[name] = { light, dark };
}

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [primeiro plano, fundo, mínimo]: 4,5 para texto; 3 para bordas e ícones.
const pairs = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text-soft', 'bg', 4.5], ['text-soft', 'surface', 4.5],
  ['on-primary', 'primary', 4.5], ['primary', 'bg', 4.5], ['primary', 'surface', 4.5],
  ['success-fg', 'success-bg', 4.5], ['info-fg', 'info-bg', 4.5], ['danger-fg', 'danger-bg', 4.5], ['warning-fg', 'warning-bg', 4.5],
  ['success-fg', 'surface', 4.5], ['danger-fg', 'surface', 4.5], ['warning-fg', 'surface', 4.5],
  ['success-fg', 'weekend-bg', 4.5], ['success-fg', 'bg', 4.5], ['on-primary', 'primary', 4.5], ['text-soft', 'today-bg', 4.5],
  ['primary', 'weekend-bg', 3], ['primary', 'bg', 3],
  ['text', 'today-bg', 4.5], ['text', 'weekend-bg', 4.5], ['text-soft', 'weekend-bg', 4.5],
  ['accent-hoje', 'bg', 4.5], ['accent-mes', 'bg', 4.5], ['accent-ajustes', 'bg', 4.5],
  ['accent-conferencias', 'bg', 4.5],
  ['border', 'surface', 3], ['border', 'bg', 3],
];

// Folha de frequência e relatório de sala têm cores fixas, do modelo em papel: lidas do próprio app.css.
const app = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
function declared(selector, property) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [, body] of app.matchAll(new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`, 'g'))) {
    const found = new RegExp(`(?:^|[ ;])${property}: (#[0-9a-f]{3,6})`, 'i').exec(body)?.[1];
    if (found) return found.length === 4 ? `#${[...found.slice(1)].map((c) => c + c).join('')}` : found;
  }
  return null;
}
// [nome, regra da letra, regra do fundo]
const printed = [
  ['título da folha', '.freq-title', '.freq-title'],
  ['rótulo das horas', '.freq-total span', '.freq-total span'],
  ['dados do cabeçalho', '.freq-head', '.freq-info'],
  ['cabeçalho da tabela', '.sheet-freq .sheet-table thead th', '.sheet-freq .sheet-table thead th'],
  ['domingo', '.sheet-freq .sheet-table tr.sunday th, .sheet-freq .sheet-table tr.sunday td', '.sheet-freq .sheet-table tr.sunday th, .sheet-freq .sheet-table tr.sunday td'],
  ['célula verde', '.sheet-freq .sheet-table tbody tr td.ok', '.sheet-freq .sheet-table tbody tr td.ok'],
  ['relatório de sala: tabela', '.class-report .sheet-table', '.class-report .sheet-table'],
  ['relatório de sala: cabeçalho', '.class-report .sheet-table thead th, .class-report .sheet-table thead td', '.class-report .sheet-table thead th, .class-report .sheet-table thead td'],
  ['relatório de sala: total', '.class-report .sheet-table tfoot th, .class-report .sheet-table tfoot td', '.class-report .sheet-table tfoot th, .class-report .sheet-table tfoot td'],
];
for (const [name, fgRule, bgRule] of printed) {
  test(`contraste da folha: ${name} (mínimo 4,5:1)`, () => {
    const [fg, bg] = [declared(fgRule, 'color'), declared(bgRule, 'background')];
    assert.ok(fg && bg, `cor não achada: ${fg} sobre ${bg}`);
    const value = ratio(fg, bg);
    assert.ok(value >= 4.5, `${value.toFixed(2)}:1`);
  });
}

for (const mode of ['light', 'dark']) {
  for (const [fg, bg, minimum] of pairs) {
    test(`contraste ${mode}: ${fg} sobre ${bg} (mínimo ${minimum}:1)`, () => {
      assert.ok(tokens[fg] && tokens[bg], `token ausente: ${fg} ou ${bg}`);
      const value = ratio(tokens[fg][mode], tokens[bg][mode]);
      assert.ok(value >= minimum, `${value.toFixed(2)}:1`);
    });
  }
}
