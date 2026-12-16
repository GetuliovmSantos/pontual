import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSheets, dateToSerial, RecordNotFoundError, recordToRow, rowToRecord, serialToDate,
} from '../src/sheets.js';

const record = {
  id: 'a', date: '2026-10-01', shift: 'Manhã', activity: 'Turma A', type: 'Sala',
  start: 430, end: 750, note: '', updatedAt: '2026-10-01T15:30:00.000Z',
};

function setup(ids = [], valueRanges) {
  const calls = [];
  const request = async (url, { method = 'GET', body } = {}) => {
    calls.push({ url: decodeURIComponent(url), method, body });
    if (url.includes('values:batchGet')) return { valueRanges };
    if (url.includes('fields=sheets.properties')) {
      return { sheets: [{ properties: { sheetId: 7, title: 'Lançamentos' } }] };
    }
    if (method === 'GET') return { values: ids.map((id) => [id]) };
    return {};
  };
  return { sheets: createSheets({ request }), calls };
}

test('datas usam o número de série da planilha', () => {
  assert.equal(dateToSerial('2026-11-25'), 46351);
  assert.equal(serialToDate(46351), '2026-11-25');
});

test('registro vai e volta sem perder minutos', () => {
  assert.deepEqual(rowToRecord(recordToRow(record)), record);
});

test('load separa linhas ilegíveis e ignora linhas vazias', async () => {
  const { sheets } = setup([], [
    { values: [recordToRow(record), [], ['b', 'ontem', 'Tarde']] },
    { values: [['Turma A', 'Sala', 'Sim'], ['Antiga', 'Extra', 'Não']] },
    { values: [[36526, 'valorHora', 25], [36526, 'dsrFator', 'texto'], ['x', 'valorHora', 1]] },
    { values: [[36526, 320, 360], [36526, '', 360]] },
  ]);
  const data = await sheets.load('x');
  assert.equal(data.records.length, 1);
  assert.deepEqual(data.problems, [4]);
  assert.deepEqual(data.activities.map((a) => a.active), [true, false]);
  assert.deepEqual(data.params, [[36526, 'valorHora', 25]]);
  assert.deepEqual(data.conversion, [[36526, 320, 360]]);
});

test('horário digitado à mão na aba Folha continua sendo número', async () => {
  const { sheets } = setup([], [{}, {}, {}, {}, {}, { values: [[' 2026-12-14 ', 8 / 24, 12 / 24]] }]);
  const { timesheet } = await sheets.load('x');
  assert.deepEqual(timesheet, [['2026-12-14', 8 / 24, 12 / 24, '', '']]);
  const { buildTimesheet } = await import('../src/timesheet.js');
  const sheet = buildTimesheet({
    records: [{ ...record, date: '2026-12-14', start: 480, end: 720 }], params: [], conversion: [], month: '2026-12',
    report: { modo: 'orientado' }, rows: timesheet,
  });
  assert.equal(sheet.days.find((day) => day.date === '2026-12-14').minutes, 240);
});

test('coluna inserida em Lançamentos: não lê e diz qual coluna mudou', async () => {
  const header = ['ID', 'Data', 'Turno', 'Atividade', 'Tipo', 'Entrada', 'Saída', 'Observação', 'Atualizado em'];
  const load = (row) => setup([], [...Array(7).fill({}), { values: [row] }]).sheets.load('x');
  await assert.rejects(load(header.toSpliced(7, 0, 'Sala usada').slice(0, 9)), /coluna H deveria ser "Observação".*"Sala usada"/);
  await load(header.map((name) => ` ${name.toUpperCase()} `));
});

test('registro novo é acrescentado sem interpretar fórmulas', async () => {
  const { sheets, calls } = setup();
  await sheets.save('x', record, { isNew: true });
  assert.match(calls.at(-1).url, /A2:I2:append\?valueInputOption=RAW$/);
});

test('registro existente é atualizado na própria linha, mesmo ao repetir um "novo"', async () => {
  const { sheets, calls } = setup(['z', 'a']);
  await sheets.save('x', record, { isNew: true });
  assert.equal(calls.at(-1).method, 'PUT');
  assert.match(calls.at(-1).url, /!A3:I3\?/);
});

test('editar registro removido em outro aparelho falha', async () => {
  const { sheets, calls } = setup(['z']);
  await assert.rejects(sheets.save('x', record, { isNew: false }), RecordNotFoundError);
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('remove apaga só a linha do registro', async () => {
  const { sheets, calls } = setup(['z', 'a']);
  await sheets.remove('x', 'a');
  assert.deepEqual(calls.at(-1).body.requests[0].deleteDimension.range,
    { sheetId: 7, dimension: 'ROWS', startIndex: 2, endIndex: 3 });
});

test('remove devolve o registro como estava na planilha; inexistente, null', async () => {
  const request = async (url, { method = 'GET' } = {}) => {
    if (url.includes('fields=sheets.properties')) return { sheets: [{ properties: { sheetId: 7, title: 'Lançamentos' } }] };
    return method === 'GET' ? { values: [recordToRow(record)] } : {};
  };
  assert.deepEqual(await createSheets({ request }).remove('x', 'a'), record);
  assert.equal(await createSheets({ request }).remove('x', 'b'), null);
});

test('remover registro inexistente não altera a planilha', async () => {
  const { sheets, calls } = setup(['z']);
  await sheets.remove('x', 'a');
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('updateConfig lê a aba agora e grava tudo numa só chamada, com o transformado', async () => {
  const { sheets, calls } = setup(['unused']);
  // o fake devolve [[id]...] para leituras simples: aqui só importa a chamada de gravação
  await sheets.updateConfig('x', 'activities', (rows) => [...rows, ['Nova', 'Extra', 'Sim']]);
  const put = calls.at(-1);
  assert.equal(put.method, 'PUT');
  assert.match(put.url, /Atividades'!A2:C3\?valueInputOption=RAW$/);
  assert.deepEqual(put.body.values, [['unused', '', ''], ['Nova', 'Extra', 'Sim']]);
});

test('updateConfig limpa as linhas que sobram quando o resultado é menor', async () => {
  const { sheets, calls } = setup(['a', 'b', 'c']);
  await sheets.updateConfig('x', 'conversion', () => [['a', 1, 2]]);
  assert.deepEqual(calls.at(-1).body.values, [['a', 1, 2], ['', '', ''], ['', '', '']]);
});

test('updateConfig não grava se a transformação falhar e não mexe nos lançamentos', async () => {
  const { sheets, calls } = setup(['a']);
  await assert.rejects(sheets.updateConfig('x', 'params', () => { throw new Error('inválido'); }), /inválido/);
  assert.ok(calls.every((c) => c.method === 'GET'));
  await assert.rejects(sheets.updateConfig('x', 'records', (r) => r), /não pode/);
});

const rec = (id) => ({ ...record, id });

test('saveMany grava todos numa só chamada de gravação', async () => {
  const { sheets, calls } = setup(['z']);
  assert.equal(await sheets.saveMany('x', [rec('a'), rec('b'), rec('c')]), 3);
  const writes = calls.filter((c) => c.method !== 'GET');
  assert.equal(writes.length, 1);
  assert.match(writes[0].url, /A3:I3:append\?valueInputOption=RAW$/);
  assert.equal(writes[0].body.values.length, 3);
});

test('saveMany pula os IDs que já estão na planilha, então repetir não duplica', async () => {
  const { sheets, calls } = setup(['a', 'b']);
  assert.equal(await sheets.saveMany('x', [rec('a'), rec('b'), rec('c')]), 1);
  assert.equal(calls.at(-1).body.values.length, 1);
  const again = setup(['a', 'b', 'c']);
  assert.equal(await again.sheets.saveMany('x', [rec('a'), rec('b'), rec('c')]), 0);
  assert.ok(again.calls.every((c) => c.method === 'GET'));
});

test('removeMany apaga as linhas do fim para o começo, numa só chamada', async () => {
  const { sheets, calls } = setup(['a', 'z', 'b', 'c']);
  assert.equal(await sheets.removeMany('x', ['a', 'c', 'b']), 3);
  const batch = calls.at(-1);
  assert.deepEqual(batch.body.requests.map((r) => r.deleteDimension.range.startIndex), [4, 3, 1]);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 1);
});

test('removeMany ignora IDs ausentes e não altera a planilha se não achar nenhum', async () => {
  const { sheets, calls } = setup(['z']);
  assert.equal(await sheets.removeMany('x', ['a', 'b']), 0);
  assert.ok(calls.every((c) => c.method === 'GET'));
});

test('ID repetido na planilha: não grava nem exclui "no chute" e diz quais são as linhas', async () => {
  for (const act of [
    (s) => s.save('x', record, { isNew: false }),
    (s) => s.remove('x', 'a'),
    (s) => s.removeMany('x', ['a']),
  ]) {
    const { sheets, calls } = setup(['a', 'a']);
    await assert.rejects(act(sheets), /2 linhas com o mesmo ID \(linhas 2 e 3\)/);
    assert.ok(calls.every((c) => c.method === 'GET'));
  }
});

const loadWith = async ({ records = [], params = [], conversion = [] }) => setup([], [
  { values: records }, {}, { values: params }, { values: conversion },
]).sheets.load('x');

test('linha ilegível de Parâmetros ou Conversão é ignorada com aviso; vazia não anula a tabela', async () => {
  const data = await loadWith({
    params: [[36526, ' ValorHora ', 25], [], [36526, 'valorHora', 'R$ 50,00'], ['ontem', 'dsrFator', 0]],
    conversion: [[36526, 320, 360], [], ['', '', ''], [46000], [46000, 'x', 360]],
  });
  assert.deepEqual(data.params, [[36526, 'valorHora', 25]]);
  assert.deepEqual(data.conversion, [[36526, 320, 360]]);
  assert.deepEqual(data.configProblems, [
    'Parâmetros, linha 4: valor não é número',
    'Parâmetros, linha 5: vigência não é data',
    'Conversão de aula, linha 5: minutos reais não é número',
    'Conversão de aula, linha 6: minutos reais não é número',
  ]);
});

test('turno digitado à mão é normalizado; saída antes da entrada e data fora de 2000-2099 são ilegíveis', async () => {
  const row = (patch) => recordToRow(record).map((cell, i) => patch[i] ?? cell);
  assert.equal(rowToRecord(row({ 2: 'noite' })).shift, 'Noite');
  assert.equal(rowToRecord(row({ 2: 'manha ' })).shift, 'Manhã');
  const data = await loadWith({ records: [row({ 5: 0.5, 6: 1 / 3 }), row({ 1: 14 }), row({ 1: 1e9 }), row({ 1: 73051 }), row({})] });
  assert.deepEqual(data.problems, [2, 3, 4, 5]);
  assert.equal(data.records.length, 1);
});

test('com linha vazia no meio, o registro novo vai depois da última linha ocupada', async () => {
  const { sheets, calls } = setup(['z', '', 'y', 'w']);
  await sheets.save('x', record, { isNew: true });
  assert.match(calls.at(-1).url, /A6:I6:append/);
});

test('cabeçalho de Lançamentos todo apagado não impede de abrir', async () => {
  const { sheets } = setup([], [{ values: [recordToRow(record)] }, {}, {}, {}, {}, {}, {}, {}]);
  assert.equal((await sheets.load('x')).records.length, 1);
});
