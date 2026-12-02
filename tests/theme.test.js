import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTheme } from '../src/ui/theme.js';

function setup(initial) {
  const memory = new Map(initial ? [['pontual.theme', initial]] : []);
  const storage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  };
  const root = { dataset: {} };
  return { theme: createTheme({ storage, root }), memory, root };
}

test('sem escolha, o tema é automático', () => {
  assert.equal(setup().theme.get(), 'auto');
  assert.equal(setup('qualquer coisa').theme.get(), 'auto');
});

test('escolher claro ou escuro marca a página e guarda a preferência', () => {
  const { theme, memory, root } = setup();
  theme.set('dark');
  assert.deepEqual([theme.get(), root.dataset.theme, memory.get('pontual.theme')], ['dark', 'dark', 'dark']);
});

test('voltar ao automático remove a marca e a preferência', () => {
  const { theme, memory, root } = setup('light');
  theme.set('auto');
  assert.deepEqual([theme.get(), root.dataset.theme, memory.size], ['auto', undefined, 0]);
});

test('valor desconhecido é ignorado', () => {
  const { theme, memory } = setup();
  theme.set('roxo');
  assert.equal(memory.size, 0);
});

test('armazenamento indisponível não quebra', () => {
  const storage = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() { throw new Error('bloqueado'); } };
  const root = { dataset: {} };
  const theme = createTheme({ storage, root });
  theme.set('dark');
  assert.equal(root.dataset.theme, 'dark');
  assert.equal(theme.get(), 'auto');
});
