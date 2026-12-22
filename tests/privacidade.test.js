// A política de privacidade precisa citar o que a planilha guarda: aba nova no schema pede texto novo aqui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHEETS } from '../src/schema.js';

const page = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
// Uma expressão por aba da planilha (schema.js).
const promised = {
  records: /turnos: data/,
  activities: /atividades/,
  params: /parâmetros/,
  conversion: /conversão de aula/,
  report: /dados do cabeçalho/,
  timesheet: /ajustes da folha/,
  classes: /turmas \(curso/,
};

test('a página de privacidade cita cada aba que o app grava', () => {
  for (const { key, title } of SHEETS) {
    assert.ok(promised[key], `aba nova sem texto de privacidade: ${title}`);
    assert.match(page, promised[key], title);
  }
});
