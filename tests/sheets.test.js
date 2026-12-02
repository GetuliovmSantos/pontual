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

test('registro novo é acrescentado sem interpretar fórmulas', async () => {
  const { sheets, calls } = setup();
  await sheets.save('x', record, { isNew: true });
  assert.match(calls.at(-1).url, /:append\?valueInputOption=RAW$/);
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

test('remover registro inexistente não altera a planilha', async () => {
  const { sheets, calls } = setup(['z']);
  await sheets.remove('x', 'a');
  assert.ok(calls.every((c) => c.method === 'GET'));
});
