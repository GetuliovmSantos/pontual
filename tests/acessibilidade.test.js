import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAnnouncer } from '../src/ui/announce.js';

const setup = () => {
  const region = { textContent: '' };
  const spoken = [];
  const announcer = createAnnouncer(() => region, (fn) => { fn(); spoken.push(region.textContent); });
  return { announcer, spoken };
};

test('anuncia cada mensagem uma vez enquanto ela continua na tela', () => {
  const { announcer, spoken } = setup();
  announcer.update(['Salvando…']);
  announcer.update(['Salvando…']);
  announcer.update(['Salvo.', 'Atenção: turno longo.']);
  announcer.update(['Salvo.']);
  assert.deepEqual(spoken, ['Salvando…', 'Salvo. Atenção: turno longo.']);
});

test('mensagem que saiu e voltou é anunciada de novo', () => {
  const { announcer, spoken } = setup();
  announcer.update(['Salvo.']);
  announcer.update([]);
  announcer.update(['Salvo.']);
  assert.equal(spoken.length, 2);
});

test('a região de anúncios e o link de pular existem fora da área redesenhada', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const main = html.indexOf('<main id="app"');
  assert.ok(html.indexOf('id="live"') > -1 && html.indexOf('id="live"') < main);
  assert.ok(html.indexOf('id="skip"') > -1 && html.indexOf('id="skip"') < main);
});
