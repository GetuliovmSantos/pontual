import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hrefFor, parseRoute } from '../src/ui/route.js';

test('endereço vazio ou desconhecido cai em Hoje, na sub-aba Turno', () => {
  assert.deepEqual(parseRoute(''), { tab: 'hoje', sub: 'turno' });
  assert.deepEqual(parseRoute('#/nada'), { tab: 'hoje', sub: 'turno' });
  assert.deepEqual(parseRoute(undefined), { tab: 'hoje', sub: 'turno' });
  assert.deepEqual(parseRoute('#/hoje/periodo'), { tab: 'hoje', sub: 'periodo' });
});

test('abas e sub-abas válidas são respeitadas', () => {
  assert.deepEqual(parseRoute('#/mes/conferencias'), { tab: 'mes', sub: 'conferencias' });
  assert.deepEqual(parseRoute('#/ajustes/aparencia'), { tab: 'ajustes', sub: 'aparencia' });
  assert.deepEqual(parseRoute('#/ajustes/conta'), { tab: 'ajustes', sub: 'conta' });
});

test('sub-aba ausente ou inválida usa o padrão; no Mês, o calendário', () => {
  assert.deepEqual(parseRoute('#/mes'), { tab: 'mes', sub: 'calendario' });
  assert.deepEqual(parseRoute('#/mes/xyz'), { tab: 'mes', sub: 'calendario' });
  assert.deepEqual(parseRoute('#/mes/grade'), { tab: 'mes', sub: 'grade' }); // a rota da grade continua válida
  assert.deepEqual(parseRoute('#/mes/lista'), { tab: 'mes', sub: 'lista' });
  assert.deepEqual(parseRoute('#/ajustes'), { tab: 'ajustes', sub: 'planilha' });
});

test('hrefFor monta o endereço', () => {
  assert.equal(hrefFor('hoje'), '#/hoje');
  assert.equal(hrefFor('mes', 'grade'), '#/mes/grade');
});
