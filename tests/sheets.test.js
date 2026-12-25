import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSheets, dateToSerial, RecordNotFoundError, recordToRow, rowToRecord, serialToDate,
} from '../src/sheets.js';
import { ApiError } from '../src/http.js';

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

test('remove esvazia só a linha do registro, sem mover as outras', async () => {
  const { sheets, calls } = setup(['z', 'a']);
  await sheets.remove('x', 'a');
  assert.match(calls.at(-1).url, /values:batchClear$/);
  assert.deepEqual(calls.at(-1).body.ranges, ["'Lançamentos'!A3:I3"]);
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

test('updateConfig lê a aba agora e, para um item novo no fim, só acrescenta', async () => {
  const { sheets, calls } = setup(['unused']);
  // o fake devolve [[id]...] para leituras simples: aqui só importa a chamada de gravação
  await sheets.updateConfig('x', 'activities', (rows) => [...rows, ['Nova', 'Extra', 'Sim']]);
  const added = calls.at(-1);
  assert.match(added.url, /Atividades'!A3:C3:append\?valueInputOption=RAW$/);
  assert.deepEqual(added.body.values, [['Nova', 'Extra', 'Sim']]);
});

test('updateConfig grava só a linha que mudou e esvazia só a removida', async () => {
  const changed = setup(['a', 'b', 'c']);
  await changed.sheets.updateConfig('x', 'conversion', (rows) => rows.map((row) => (row[0] === 'b' ? ['b', 1, 2] : row)));
  assert.match(changed.calls.at(-1).url, /values:batchUpdate$/);
  assert.deepEqual(changed.calls.at(-1).body.data, [{ range: "'Conversão de aula'!A3:C3", values: [['b', 1, 2]] }]);
  const removed = setup(['a', 'b', 'c']);
  await removed.sheets.updateConfig('x', 'conversion', (rows) => rows.filter((row) => row[0] !== 'b'));
  assert.deepEqual(removed.calls.at(-1).body.data, [{ range: "'Conversão de aula'!A3:C3", values: [['', '', '']] }]);
});

test('updateConfig que reordena a aba regrava tudo numa só chamada, limpando as sobras', async () => {
  const { sheets, calls } = setup(['a', 'b', 'c']);
  await sheets.updateConfig('x', 'conversion', () => [['b', 1, 2], ['a', 1, 2]]);
  assert.equal(calls.at(-1).method, 'PUT');
  assert.deepEqual(calls.at(-1).body.values, [['b', 1, 2], ['a', 1, 2], ['', '', '']]);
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

test('removeMany esvazia as linhas pedidas numa só chamada', async () => {
  const { sheets, calls } = setup(['a', 'z', 'b', 'c']);
  assert.equal(await sheets.removeMany('x', ['a', 'c', 'b']), 3);
  assert.deepEqual(calls.at(-1).body.ranges, ["'Lançamentos'!A2:I2", "'Lançamentos'!A5:I5", "'Lançamentos'!A4:I4"]);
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

// ---------- Dois aparelhos na mesma planilha ----------

const HEADER = ['ID', 'Data', 'Turno', 'Atividade', 'Tipo', 'Entrada', 'Saída', 'Observação', 'Atualizado em'];

// Planilha falsa que guarda as linhas de verdade. "device" devolve um app que, antes da primeira gravação,
// deixa o outro aparelho agir: é o intervalo entre ler o número da linha e gravar nele.
function spreadsheet(tabs) {
  const data = Object.fromEntries(Object.entries(tabs).map(([title, rows]) => [title, [['cabeçalho'], ...rows]]));
  const col = (letter) => letter.charCodeAt(0) - 65;
  const parse = (range) => {
    const [, title, from, start, to, end] = /^'(.+)'!([A-Z])(\d+)(?::([A-Z])(\d*))?$/.exec(range);
    return { rows: data[title], from: col(from), to: col(to ?? from), start: start - 1, end: end ? Number(end) : null };
  };
  const filled = (row = []) => row.some((cell) => cell !== '' && cell !== undefined);
  const write = (range, values) => {
    const { rows, from, start } = parse(range);
    values.forEach((cells, i) => {
      while (rows.length <= start + i) rows.push([]);
      const row = rows[start + i];
      cells.forEach((cell, j) => { while (row.length < from + j) row.push(''); row[from + j] = cell; });
    });
  };
  const fake = async (url, { method = 'GET', body } = {}) => {
    const path = decodeURIComponent(url);
    if (path.includes('fields=sheets.properties')) return { sheets: [{ properties: { sheetId: 7, title: 'Lançamentos' } }] };
    if (path.endsWith('values:batchUpdate')) body.data.forEach((item) => write(item.range, item.values));
    else if (path.endsWith('values:batchClear')) {
      for (const range of body.ranges) {
        const { rows, from, to, start, end } = parse(range);
        for (let i = start; i < (end ?? rows.length); i += 1) (rows[i] ?? []).forEach((c, j) => { if (j >= from && j <= to) rows[i][j] = ''; });
      }
    } else if (path.endsWith(':batchUpdate')) {
      body.requests.forEach(({ deleteDimension: { range } }) => data['Lançamentos'].splice(range.startIndex, range.endIndex - range.startIndex));
    } else {
      const range = /values\/(.+?)(:append)?(\?|$)/.exec(path);
      if (method === 'PUT') write(range[1], body.values);
      else if (range[2]) {
        const { rows, from, start } = parse(range[1]);
        let line = start;
        while (filled(rows[line])) line += 1;
        write(`${range[1].split('!')[0]}!${String.fromCharCode(65 + from)}${line + 1}`, body.values);
      } else {
        const { rows, from, to, start } = parse(range[1]);
        const found = rows.slice(start).map((row) => row.slice(from, to + 1));
        while (found.length && !filled(found.at(-1))) found.pop();
        return { values: found };
      }
    }
    return {};
  };
  const app = createSheets({ request: fake });
  const device = (other) => {
    let pending = other;
    return createSheets({
      request: async (url, options = {}) => {
        if (pending && options.method && options.method !== 'GET') {
          const act = pending;
          pending = null;
          await act(app);
        }
        return fake(url, options);
      },
    });
  };
  const content = (title) => data[title].slice(1).filter(filled);
  return { app, device, content, data };
}

const turns = (...ids) => ids.map((id) => recordToRow(rec(id)));
const notes = (book) => book.content('Lançamentos').map((row) => `${row[0]}:${row[7]}`);

test('dois aparelhos: editar um turno enquanto o outro apaga um de cima não duplica nem perde', async () => {
  const book = spreadsheet({ Lançamentos: turns('x', 'y', 'z') });
  const b = book.device((a) => a.remove('s', 'x'));
  await b.save('s', { ...rec('y'), note: 'novo' }, { isNew: false });
  assert.deepEqual(notes(book), ['y:novo', 'z:']);
});

test('dois aparelhos: apagar enquanto o outro apaga um de cima atinge só os dois pedidos', async () => {
  const book = spreadsheet({ Lançamentos: turns('x', 'y', 'z') });
  await book.device((a) => a.remove('s', 'x')).remove('s', 'y');
  assert.deepEqual(notes(book), ['z:']);
});

test('dois aparelhos: excluir um período com edição e exclusão no meio atinge só o período', async () => {
  const book = spreadsheet({ Lançamentos: turns('x', 'p1', 'y', 'p2', 'z') });
  const a = book.device(async (b) => {
    await b.remove('s', 'x');
    await b.save('s', { ...rec('y'), note: 'novo' }, { isNew: false });
  });
  assert.equal(await a.removeMany('s', ['p1', 'p2']), 2);
  assert.deepEqual(notes(book), ['y:novo', 'z:']);
});

test('dois aparelhos: renomear turma enquanto o outro apaga um turno não troca o nome do turno errado', async () => {
  const rows = ['x', 'y', 'z'].map((id) => recordToRow({ ...rec(id), note: id === 'y' ? 'T1' : 'T9' }));
  const book = spreadsheet({ Lançamentos: rows });
  await book.device((b) => b.remove('s', 'x')).renameNote('s', 'T1', 'T2');
  assert.deepEqual(notes(book), ['y:T2', 'z:T9']);
});

test('excluir deixa a linha vazia, o Desfazer devolve o turno e a sobra de um nome não vira linha ilegível', async () => {
  const book = spreadsheet({ Lançamentos: turns('x', 'y', 'z') });
  await book.app.remove('s', 'y');
  assert.equal(book.data['Lançamentos'].length, 4);
  await book.app.save('s', rec('y'), { isNew: true });
  assert.deepEqual(book.content('Lançamentos').map((row) => row[0]), ['x', 'z', 'y']);
  const { sheets } = setup([], [{ values: [['', '', '', '', '', '', '', 'T2'], recordToRow(record)] }, {}, {}, {}]);
  const loaded = await sheets.load('s');
  assert.deepEqual(loaded.problems, []);
  assert.equal(loaded.records.length, 1);
});

const add = (name) => (rows) => [...rows, [name, 'Curso', 'UC', '']];
const drop = (name) => (rows) => rows.filter((row) => row[0] !== name);

test('dois aparelhos: duas turmas novas ao mesmo tempo ficam as duas', async () => {
  const book = spreadsheet({ Turmas: [['A', 'Curso', 'UC', '']] });
  await book.device((b) => b.updateConfig('s', 'classes', add('B'))).updateConfig('s', 'classes', add('C'));
  assert.deepEqual(book.content('Turmas').map((row) => row[0]), ['A', 'B', 'C']);
});

test('dois aparelhos: remover ou editar um cadastro não apaga o que o outro acabou de incluir', async () => {
  const start = [['A', 'Curso', 'UC', ''], ['B', 'Curso', 'UC', '']];
  const removing = spreadsheet({ Turmas: start.map((row) => [...row]) });
  await removing.device((b) => b.updateConfig('s', 'classes', add('C'))).updateConfig('s', 'classes', drop('A'));
  assert.deepEqual(removing.content('Turmas').map((row) => row[0]), ['B', 'C']);
  const editing = spreadsheet({ Turmas: start.map((row) => [...row]) });
  const edit = (rows) => rows.map((row) => (row[0] === 'B' ? ['B2', 'Curso', 'UC', ''] : row));
  await editing.device((b) => b.updateConfig('s', 'classes', add('C'))).updateConfig('s', 'classes', edit);
  assert.deepEqual(editing.content('Turmas').map((row) => row[0]), ['A', 'B2', 'C']);
});

test('cadastro com linha vazia no meio: chave nova vai para o fim e nada é regravado sem mudança', async () => {
  const book = spreadsheet({ Relatórios: [['empresa', 'E'], [], ['modo', 'real']] });
  await book.app.updateConfig('s', 'report', (rows) => [...rows.filter((row) => row[0]).map((row) => [...row]), ['nome', 'N']]);
  assert.deepEqual(book.data['Relatórios'].slice(1), [['empresa', 'E'], [], ['modo', 'real'], ['nome', 'N']]);
  let writes = 0;
  const quiet = createSheets({ request: async (url, options = {}) => { if (options.method) writes += 1; return { values: [['empresa', 'E'], [], ['modo', 'real']] }; } });
  await quiet.updateConfig('s', 'report', (rows) => rows.filter((row) => row[0]));
  assert.equal(writes, 0);
});

test('aba renomeada com o app aberto: ajustar e renomear turma dizem qual é o problema, sem gravar', async () => {
  let writes = 0;
  const sheets = createSheets({ request: async (url, options = {}) => {
    if (options.method) writes += 1;
    throw new ApiError(400, 'Unable to parse range: x');
  } });
  await assert.rejects(sheets.updateConfig('x', 'params', (rows) => rows), /Falta uma aba/);
  await assert.rejects(sheets.renameNote('x', 'a', 'b'), /Falta uma aba/);
  assert.equal(writes, 0);
});

test('load diz o ID de cada linha ilegível, na mesma ordem das linhas', async () => {
  const data = await loadWith({ records: [['b', 'ontem', 'Tarde'], recordToRow(record), ['', 'x']] });
  assert.deepEqual(data.problems, [2, 4]);
  assert.deepEqual(data.unreadableIds, ['b', '']);
});
