import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../src/records.js';
import { createStore } from '../src/state.js';
import { ReauthRequiredError } from '../src/auth.js';

function setup() {
  const saved = [];
  const fail = { save: null };
  const auth = { ensureFresh: async () => {}, signIn: async () => {} };
  const sheets = {
    load: async () => ({
      records: [...saved], activities: [{ name: 'Turma A', type: 'Sala', active: true }], problems: [],
    }),
    save: async (id, record) => {
      if (fail.save) throw fail.save;
      const index = saved.findIndex((r) => r.id === record.id); // grava por ID, como a planilha
      if (index >= 0) saved[index] = record;
      else saved.push(record);
    },
    remove: async (id, recordId) => {
      const index = saved.findIndex((r) => r.id === recordId);
      return index < 0 ? null : saved.splice(index, 1)[0];
    },
  };
  let n = 0;
  const store = createStore({});
  const records = createRecords({
    auth, sheets, store, newId: () => `id${n += 1}`, today: () => '2026-10-01',
  });
  const fill = () => {
    records.change('start', '13:10');
    records.change('end', '18:30');
    records.change('note', 'T1');
  };
  return { records, store, saved, fail, fill, sheets };
}

test('salva o registro, sugere o turno e limpa o formulário', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  assert.equal(saved[0].shift, 'Tarde');
  assert.equal(store.get().message, 'Salvo na planilha: 01/10/2026, 13:10 a 18:30.');
  // O formulário seguinte já vem no primeiro turno livre do dia (a tarde foi salva), com o horário padrão dele.
  assert.equal(records.getDraft().shift, 'Manhã');
  assert.equal(records.getDraft().start, '08:00');
});

test('falha ao salvar não diz que salvou, mantém o digitado e permite reconectar', async () => {
  const { records, store, saved, fail, fill } = setup();
  await records.open('x');
  fill();
  fail.save = new ReauthRequiredError('x');
  await records.save();
  assert.equal(store.get().message, '');
  assert.equal(store.get().failure.reauth, true);
  assert.equal(records.getDraft().start, '13:10');
  fail.save = null;
  await records.retry();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, 'id1');
  assert.equal(store.get().failure, null);
});

test('abrir o formulário já traz o turno livre com horário; salvar sem mexer grava esse turno', async () => {
  const { records, saved } = setup();
  await records.open('x');
  assert.deepEqual([records.getDraft().shift, records.getDraft().start], ['Manhã', '08:00']);
  assert.equal(records.hasUnsaved(), false); // o padrão não conta como digitado
  records.pickShift('Tarde');
  assert.equal(records.hasUnsaved(), false, 'trocar de turno só traz o horário padrão do outro');
  records.change('end', '16:30');
  assert.equal(records.hasUnsaved(), true);
  records.change('note', 'T1');
  await records.save();
  assert.equal(saved.length, 1);
});

test('erro de validação não grava', async () => {
  const { records, store, saved } = setup();
  await records.open('x');
  records.change('start', '');
  records.change('end', '');
  await records.save();
  assert.equal(saved.length, 0);
  assert.ok(store.get().errors.length > 0);
});

test('excluir o registro em edição limpa o formulário', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  await records.remove(saved[0].id);
  assert.equal(store.get().editingId, null);
  assert.equal(store.get().records.length, 0);
});

test('quando a tela é avisada de que há dados, o rascunho já existe', async () => {
  const { records, store } = setup();
  const drafts = [];
  store.subscribe((state) => { if (state.loaded) drafts.push(records.getDraft()); });
  await records.open('x');
  assert.ok(drafts.length > 0 && drafts.every(Boolean));
});

test('repetir último turno copia horários, turno e atividade', async () => {
  const { records, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.repeatLast();
  const draft = records.getDraft();
  assert.deepEqual([draft.start, draft.end, draft.shift, draft.activity], ['13:10', '18:30', 'Tarde', 'Turma A']);
  assert.notEqual(draft.id, saved[0].id);
});

test('repetir diz o que copiou e o aviso some ao digitar', async () => {
  const { records, store, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.repeatLast();
  assert.equal(store.get().message, 'Copiado de 01/10/2026: Tarde, 13:10 a 18:30 · Turma A · T1. Ainda não salvou: confira e salve.');
  // É só informação (não "Pronto"): a tela compara a mensagem com infoMessage.
  assert.equal(store.get().infoMessage, store.get().message);
  assert.equal(records.dismissMessage(), true);
  assert.equal(store.get().message, '');
});

test('voltar para hoje: só faz sentido em outro dia e leva a data de volta', async () => {
  const { records, store } = setup();
  await records.open('x');
  assert.equal(records.isToday(), true);
  records.setDate('2026-09-20');
  assert.equal(records.isToday(), false);
  records.goToday();
  assert.equal(store.get().date, '2026-10-01');
  assert.equal(records.getDraft().date, '2026-10-01');
  assert.equal(records.isToday(), true);
});

test('sem lançamentos, repetir não faz nada', async () => {
  const { records } = setup();
  await records.open('x');
  const before = { ...records.getDraft() };
  records.repeatLast();
  assert.deepEqual(records.getDraft(), before);
});

test('mês exibido: começa no mês de hoje e só aceita aaaa-mm válido', async () => {
  const { records, store } = setup();
  await records.open('x');
  assert.equal(store.get().month, '2026-10');
  records.setMonth('2026-11');
  records.setMonth('2026-13');
  records.setMonth('lixo');
  assert.equal(store.get().month, '2026-11');
});

test('repetir usa o último turno até o dia exibido, não de dias futuros', async () => {
  const { records, saved } = setup();
  await records.open('x');
  saved.push({ id: 'f', date: '2026-10-09', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 400, end: 500, note: '' });
  await records.load();
  const before = { ...records.getDraft() };
  records.repeatLast();
  assert.deepEqual(records.getDraft(), before);
});

test('depois de salvar, o dia continua o mesmo: vários turnos no mesmo dia são comuns', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  assert.equal(records.getDraft().date, '2026-10-01');
  assert.equal(store.get().date, '2026-10-01');
  records.change('shift', 'Noite');
  records.change('start', '19:00');
  records.change('end', '21:00');
  records.change('note', 'T1');
  await records.save();
  assert.deepEqual(saved.map((r) => [r.date, r.shift]), [['2026-10-01', 'Tarde'], ['2026-10-01', 'Noite']]);
});

test('ao salvar uma edição, a data não muda', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.setDate('2026-10-01');
  records.edit(saved[0].id);
  records.change('end', '18:45');
  await records.save();
  assert.equal(saved[0].end, 18 * 60 + 45);
  assert.equal(store.get().date, '2026-10-01');
  assert.equal(records.getDraft().date, '2026-10-01');
});

test('campo de data: fora da edição escolhe o dia da lista; na edição só muda o registro', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  records.changeDate('2026-10-05');
  assert.deepEqual([store.get().date, records.getDraft().date], ['2026-10-05', '2026-10-05']);
  fill();
  await records.save();
  records.setDate('2026-10-05');
  records.edit(saved[0].id);
  records.changeDate('2026-10-09');
  assert.equal(store.get().date, '2026-10-05');
  assert.equal(records.getDraft().date, '2026-10-09');
});

test('repetir copia a observação, menos a que o lançamento por período preenche', async () => {
  const { records, saved, fill } = setup();
  await records.open('x');
  fill();
  records.change('note', 'Turma A');
  await records.save();
  records.repeatLast();
  assert.equal(records.getDraft().note, 'Turma A');
  saved[0].note = 'Período 01/10/2026 a 05/10/2026';
  await records.load();
  records.change('note', '');
  records.repeatLast();
  assert.equal(records.getDraft().note, '');
});

test('turno que parece erro pede confirmação: o segundo Salvar com o mesmo conteúdo grava', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  records.change('start', '07:10'); // Tarde com horário de manhã
  records.change('end', '12:30');
  records.pickShift('Tarde');
  await records.save();
  assert.equal(saved.length, 0);
  assert.match(store.get().confirm.items[0], /parece turno Manhã/);
  assert.ok(records.confirmFor());
  await records.save();
  assert.equal(saved.length, 1);
  assert.equal(store.get().confirm, null);
});

test('mudar o conteúdo depois da pergunta pergunta de novo', async () => {
  const { records, saved, fill } = setup();
  await records.open('x');
  fill();
  records.change('start', '07:10');
  records.change('end', '12:30');
  records.pickShift('Tarde');
  await records.save();
  records.change('end', '12:40');
  assert.equal(records.confirmFor(), null);
  await records.save();
  assert.equal(saved.length, 0);
});

test('excluir permite desfazer (só na memória) e o registro volta com o mesmo ID', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  const id = saved[0].id;
  await records.remove(id);
  assert.equal(saved.length, 0);
  await records.undoRemove();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, id);
  assert.equal(store.get().undo, null);
});

test('editar o nome da turma de um turno pergunta se troca nos outros com o nome antigo', async () => {
  const { records, store, saved } = setup();
  saved.push(
    { id: 'a', date: '2026-10-01', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 430, end: 750, note: 'Turma X', updatedAt: '' },
    { id: 'b', date: '2026-10-02', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 430, end: 750, note: 'turma x', updatedAt: '' },
  );
  await records.open('x');
  await records.load();
  records.edit('a');
  records.change('note', 'Turma Y');
  await records.save();
  assert.equal(saved.find((r) => r.id === 'a').note, 'Turma Y');
  assert.deepEqual(store.get().renameAsk, { from: 'Turma X', to: 'Turma Y', count: 1 });
  records.dismissRename();
  assert.equal(store.get().renameAsk, null);
});

test('turma em Hoje: salva o turno e cadastra; se o cadastro falhar, repete só o cadastro', async () => {
  const { records, store, saved, sheets, fill } = setup();
  let rows = [];
  let down = true;
  let saves = 0;
  const save = sheets.save;
  sheets.save = async (...args) => { saves += 1; return save(...args); };
  sheets.updateConfig = async (id, key, transform) => {
    if (down) throw new Error('503');
    rows = transform(rows);
  };
  await records.open('x');
  fill();
  records.change('note', '');
  assert.equal(records.isClass(), true);
  records.change('adding', { previous: '' });
  records.change('course', 'Curso');
  records.change('unit', 'UC');
  await records.save();
  assert.equal(saved.length, 1);
  assert.equal(store.get().failure, null);
  assert.equal(store.get().classPending.name, 'Curso · UC');
  down = false;
  await records.retryClass();
  assert.equal(saves, 1, 'o turno não é regravado');
  assert.deepEqual(rows, [['Curso · UC', 'Curso', 'UC', '']]);
  assert.equal(store.get().classPending, null);
  assert.equal(store.get().classes[0].name, 'Curso · UC');
});

test('turma em Hoje: cadastro pela metade é erro e nada é gravado', async () => {
  const { records, store, saved, sheets, fill } = setup();
  sheets.updateConfig = async () => { throw new Error('não devia gravar'); };
  await records.open('x');
  fill();
  records.change('adding', { previous: '' });
  records.change('course', 'Curso');
  await records.save();
  assert.equal(saved.length, 0);
  assert.match(store.get().errors.join(' '), /preencha o curso e a unidade curricular/);
});

test('aula em sala sem turma não grava; com turma grava', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  for (const note of ['', '  ', 'Período 01/10/2026 a 09/10/2026']) {
    records.change('note', note);
    await records.save();
    assert.deepEqual(store.get().errors, ['Escolha a turma ou cadastre uma.']);
  }
  assert.equal(saved.length, 0);
  records.change('note', 'T1');
  await records.save();
  assert.equal(saved[0].note, 'T1');
});

test('turno antigo sem turma pede uma quando é editado', async () => {
  const { records, store, saved } = setup();
  saved.push({ id: 'a', date: '2026-10-01', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 430, end: 750, note: '', updatedAt: '' });
  await records.open('x');
  records.edit('a');
  records.change('end', '12:00');
  await records.save();
  assert.deepEqual(store.get().errors, ['Escolha a turma ou cadastre uma.']);
  assert.equal(saved[0].end, 750);
});

test('turno digitado e não salvo é reconhecido; depois de salvar, não', async () => {
  const { records, saved, fill } = setup();
  await records.open('x');
  assert.equal(records.hasUnsaved(), false);
  records.change('course', 'Curso');
  assert.equal(records.hasUnsaved(), true);
  records.change('course', '');
  fill();
  assert.equal(records.hasUnsaved(), true);
  await records.save();
  assert.equal(records.hasUnsaved(), false);
  records.edit(saved[0].id);
  assert.equal(records.hasUnsaved(), false, 'abrir para editar sem mudar nada não é pendência');
  records.change('end', '18:00');
  assert.equal(records.hasUnsaved(), true);
});

test('turno alterado em outro aparelho depois de aberto: a edição é recusada e nada é gravado', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  saved[0] = { ...saved[0], note: 'corrigido no celular', updatedAt: '2027-01-01T00:00:00.000Z' };
  records.change('end', '18:45');
  await records.save();
  await records.save();
  assert.deepEqual([saved[0].end, saved[0].note], [18 * 60 + 30, 'corrigido no celular']);
  assert.match(store.get().errors[0], /alterado em outro aparelho.*Cancelar/);
  assert.equal(store.get().records[0].note, 'corrigido no celular');
  records.cancel();
  records.edit(saved[0].id);
  records.change('end', '18:45');
  await records.save();
  assert.equal(saved[0].end, 18 * 60 + 45);
});

test('edição gravada sem resposta: tentar de novo não acusa outro aparelho', async () => {
  const { records, store, saved, sheets, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  records.change('end', '18:45');
  const save = sheets.save;
  sheets.save = async (...args) => { await save(...args); sheets.save = save; throw new Error('503'); };
  await records.save();
  await records.retry();
  assert.equal(store.get().failure, null);
  assert.deepEqual(store.get().errors, []);
  assert.match(store.get().message, /Salvo/);
  assert.equal(store.get().editingId, null);
});

test('Desfazer devolve a versão que estava na planilha; turno já excluído não tem Desfazer', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  const { id } = saved[0];
  saved[0] = { ...saved[0], note: 'do outro aparelho' };
  await records.remove(id);
  await records.undoRemove();
  assert.equal(saved[0].note, 'do outro aparelho');
  saved.length = 0;
  await records.remove(id);
  assert.equal(store.get().undo, null);
  assert.equal(store.get().message, 'Esse turno já tinha sido excluído.');
});

// A gravação chega à planilha, mas a resposta se perde.
const loseNextSave = (sheets) => {
  const save = sheets.save;
  sheets.save = async (...args) => { await save(...args); sheets.save = save; throw new Error('503'); };
};

test('turno sem confirmação e depois outro turno no mesmo formulário: os dois ficam', async () => {
  const { records, saved, sheets, fill } = setup();
  await records.open('x');
  fill();
  loseNextSave(sheets);
  await records.save();
  records.change('date', '2026-09-30');
  await records.save();
  assert.deepEqual(saved.map((r) => r.date), ['2026-10-01', '2026-09-30']);
  assert.notEqual(saved[0].id, saved[1].id);
});

test('turno sem confirmação salvo de novo sem mudar nada: não grava outra vez nem pergunta', async () => {
  const { records, store, saved, sheets, fill } = setup();
  await records.open('x');
  fill();
  records.change('start', '07:00'); // Manhã marcada como Tarde: pede confirmação
  records.pickShift('Tarde');
  records.change('start', '07:00');
  await records.save();
  loseNextSave(sheets);
  await records.save();
  let writes = 0;
  sheets.save = async () => { writes += 1; };
  await records.retry();
  assert.equal(writes, 0);
  assert.equal(saved.length, 1);
  assert.match(store.get().message, /Salvo/);
});

// Segura a próxima chamada de "name" até liberar.
const holdNext = (sheets, name) => {
  const original = sheets[name];
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  sheets[name] = async (...args) => { sheets[name] = original; await gate; return original(...args); };
  return release;
};
const tick = () => new Promise((resolve) => setTimeout(resolve));

test('salvamento pendente continua ocupando mesmo depois de outra tela recarregar os registros', async () => {
  const { records, saved, sheets, fill } = setup();
  await records.open('x');
  fill();
  const release = holdNext(sheets, 'save');
  const first = records.save();
  await tick();
  await records.load(); // é o que Ajustes faz ao salvar um parâmetro
  let writes = 0;
  const inner = sheets.save;
  sheets.save = async (...args) => { writes += 1; return inner(...args); };
  await records.save();
  release();
  await first;
  assert.equal(writes, 0);
  assert.equal(saved.length, 1);
});

test('pedido pendente, Sair e entrar com outra conta: nada é gravado nem mostrado na outra', async () => {
  for (const action of ['save', 'remove']) {
    const { records, store, sheets, saved, fill } = setup();
    await records.open('A');
    fill();
    await records.save();
    records.change('shift', 'Noite');
    records.change('start', '19:00');
    records.change('end', '21:00');
    records.change('note', 'da conta A');
    const writes = [];
    const save = sheets.save;
    sheets.save = async (id, ...rest) => { writes.push(id); return save(id, ...rest); };
    const release = holdNext(sheets, action === 'save' ? 'load' : 'remove');
    const pending = action === 'save' ? records.save() : records.remove(saved[0].id);
    await tick();
    records.close();
    sheets.load = async () => ({ records: [], activities: [], problems: [] });
    await records.open('B');
    release();
    await pending;
    assert.deepEqual(writes, []);
    assert.deepEqual(store.get().records, []);
    assert.deepEqual([store.get().message, store.get().undo, store.get().failure], ['', null, null]);
  }
});

test('"+ Lançar neste dia" no mesmo dia durante a edição volta a ser um turno novo', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  records.setDate('2026-10-01');
  assert.equal(store.get().editingId, null);
  assert.notEqual(records.getDraft().id, saved[0].id);
});

test('descartar a pergunta também tira o "Tentar de novo" dela', async () => {
  const { records, store, sheets } = setup();
  sheets.updateConfig = async () => { throw new Error('503'); };
  sheets.renameNote = async () => { throw new Error('503'); };
  await records.open('x');
  store.set({ renameAsk: { from: 'T1', to: 'T2', count: 1 } });
  await records.renameNotes();
  records.dismissRename();
  assert.equal(store.get().failure, null);
  store.set({ classPending: { name: 'T9', course: 'C', unit: 'U', code: '' } });
  sheets.load = async () => { throw new Error('503'); };
  await records.load();
  records.skipClass();
  assert.equal(store.get().failure.action, 'load', 'falha de outra ação continua');
});

test('edição com resposta perdida: mudar de novo e salvar não é "outro aparelho"', async () => {
  const { records, store, saved, sheets, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  const save = sheets.save;
  records.edit(saved[0].id);
  records.change('end', '18:00');
  sheets.save = async (...args) => { await save(...args); throw new Error('sem resposta'); };
  await records.save();
  sheets.save = save;
  records.change('end', '17:45');
  await records.save();
  assert.equal(store.get().errors.length, 0);
  assert.equal(saved[0].end, 1065);
});

test('renomear a turma com um turno dela aberto não acusa outro aparelho', async () => {
  const { records, store, saved, sheets } = setup();
  saved.push({ id: 'a', date: '2026-10-01', shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 430, end: 750, note: 'T1', updatedAt: '' });
  await records.open('x');
  await records.load();
  records.edit('a');
  sheets.renameNote = async () => { saved[0] = { ...saved[0], note: 'T2' }; return 1; };
  store.set({ renameAsk: { from: 'T1', to: 'T2', count: 1 } });
  await records.renameNotes();
  assert.equal(records.getDraft().note, 'T2');
  await records.save();
  assert.equal(store.get().errors.length, 0);
});

test('exclusão com resposta perdida: tentar de novo ainda oferece Desfazer', async () => {
  const { records, store, saved, sheets, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  const id = saved[0].id;
  let lost = true;
  sheets.remove = async () => {
    const index = saved.findIndex((r) => r.id === id);
    if (index < 0) return null;
    const [removed] = saved.splice(index, 1);
    if (lost) { lost = false; throw new Error('sem resposta'); }
    return removed;
  };
  await records.remove(id);
  await records.retry();
  assert.equal(store.get().undo?.id, id);
});

const withExtra = () => {
  const kit = setup();
  const load = kit.sheets.load;
  kit.classes = [{ name: 'T1', course: 'C', unit: 'U', code: '' }, { name: 'T2', course: 'C', unit: 'U', code: '' }];
  kit.sheets.load = async (...args) => {
    const data = await load(...args);
    return { ...data, classes: kit.classes, activities: [...data.activities, { name: 'Reunião', type: 'Extra', active: true }] };
  };
  return kit;
};

test('atividade extra não leva turma; a que o turno extra já tinha é mantida na edição', async () => {
  const { records, saved, fill } = withExtra();
  await records.open('x');
  fill();
  records.change('note', 'T1');
  records.change('activity', 'Reunião');
  assert.equal(records.isClass(), false);
  await records.save();
  assert.equal(saved[0].note, '');
  saved[0].note = 'sala dos professores';
  await records.load();
  records.edit(saved[0].id);
  records.change('end', '18:00');
  await records.save();
  assert.equal(saved[0].note, 'sala dos professores');
});

test('escolher outra turma cadastrada muda só o turno: não pergunta para trocar nos outros', async () => {
  const { records, store, saved, fill } = withExtra();
  await records.open('x');
  saved.push(...['a', 'b'].map((id, i) => ({ id, date: `2026-10-0${i + 1}`, shift: 'Manhã', activity: 'Turma A', type: 'Sala', start: 430, end: 750, note: 'T1', updatedAt: '' })));
  await records.load();
  records.edit('a');
  records.change('note', 'T2');
  await records.save();
  assert.equal(saved.find((r) => r.id === 'a').note, 'T2');
  assert.equal(store.get().renameAsk, null);
});

test('atividade extra salva sem turma', async () => {
  const { records, saved, fill } = withExtra();
  await records.open('x');
  fill();
  records.change('activity', 'Reunião');
  await records.save();
  assert.equal(saved[0].note, '');
});

// ---- Releitura ao voltar para o app (celular e computador) ----
function setupRefresh() {
  const base = setup();
  let time = 1_000_000;
  const remote = []; // o que "outro aparelho" gravou
  let reads = 0;
  const gate = { fresh: true, hold: null };
  const sheets = {
    ...base.sheets,
    load: async () => {
      reads += 1;
      if (gate.hold) await gate.hold;
      return { records: [...base.saved, ...remote], activities: [{ name: 'Turma A', type: 'Sala', active: true }], problems: [] };
    },
  };
  const store = createStore({});
  const auth = { ensureFresh: async () => {}, signIn: async () => {}, isFresh: () => gate.fresh };
  let n = 0;
  const records = createRecords({ auth, sheets, store, newId: () => `r${n += 1}`, today: () => '2026-10-01', clock: () => time });
  const elsewhere = { id: 'outro', date: '2026-09-30', shift: 'Tarde', activity: 'Turma A', type: 'Sala', start: 780, end: 1020, note: '' };
  return { records, store, remote, gate, elsewhere, reads: () => reads, wait: (ms) => { time += ms; } };
}

test('releitura: traz o que outro aparelho lançou, sem mostrar "carregando"', async () => {
  const { records, store, remote, elsewhere, wait } = setupRefresh();
  await records.open('x');
  wait(61_000);
  remote.push(elsewhere);
  assert.equal(await records.refreshData(), true);
  assert.equal(store.get().records.length, 1);
  assert.equal(store.get().status, 'idle');
});

test('releitura: no máximo uma por minuto, e não com token vencido', async () => {
  const { records, gate, reads, wait } = setupRefresh();
  await records.open('x');
  assert.equal(await records.refreshData(), false); // acabou de carregar
  wait(61_000);
  gate.fresh = false;
  assert.equal(await records.refreshData(), false); // sem popup sem clique
  assert.equal(reads(), 1);
  gate.fresh = true;
  assert.equal(await records.refreshData(), true);
  assert.equal(await records.refreshData(), false);
});

test('releitura: não mexe quando há algo digitado, edição ou exclusão pedindo confirmação', async () => {
  const { records, reads, wait } = setupRefresh();
  await records.open('x');
  wait(61_000);
  records.change('start', '13:10');
  assert.equal(await records.refreshData(), false);
  assert.equal(reads(), 1);
});

test('releitura: se um salvamento começa durante a leitura, a leitura velha é descartada', async () => {
  const { records, store, gate, wait } = setupRefresh();
  await records.open('x');
  wait(61_000);
  let release;
  gate.hold = new Promise((resolve) => { release = resolve; });
  const reading = records.refreshData();
  records.change('start', '13:10');
  records.change('end', '18:30');
  records.change('note', 'T1');
  const saving = records.save();
  release();
  assert.equal(await reading, false);
  gate.hold = null;
  await saving;
  assert.equal(store.get().records.length, 1); // o turno salvo continua na tela
});

test('releitura: falha do Google não aparece na tela', async () => {
  const { records, store, wait } = setupRefresh();
  await records.open('x');
  wait(61_000);
  const failing = createRecords({
    auth: { ensureFresh: async () => {}, isFresh: () => true }, store: createStore({}), newId: () => 'z', today: () => '2026-10-01', clock: () => 0,
    sheets: { load: async () => { throw new Error('rede'); } },
  });
  assert.equal(await failing.refreshData(), false);
});

test('turno excluído em outro aparelho durante a edição: sai da edição, mantém o digitado e salva como novo', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  const { id } = saved[0];
  records.edit(id);
  records.change('end', '18:00');
  saved.length = 0;
  await records.save();
  assert.equal(saved.length, 0, 'o primeiro toque não recria o turno');
  assert.deepEqual([store.get().editingId, store.get().failure, store.get().records.length], [null, null, 0]);
  assert.match(store.get().warnings[0], /não está mais na planilha/);
  assert.equal(records.getDraft().end, '18:00');
  await records.save();
  assert.equal(saved.length, 1);
  assert.notEqual(saved[0].id, id);
});

test('atualizar da planilha com o turno em edição já excluído: sai da edição', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  saved.length = 0;
  await records.load();
  assert.equal(store.get().editingId, null);
  assert.match(store.get().warnings[0], /não está mais na planilha/);
  assert.equal(records.getDraft().start, '13:10');
});

test('turno excluído com o campo Data apagado: o formulário volta com a data mostrada', async () => {
  const { records, store, saved, fill } = setup();
  await records.open('x');
  fill();
  await records.save();
  records.edit(saved[0].id);
  records.changeDate('');
  saved.length = 0;
  await records.save();
  assert.equal(records.getDraft().date, store.get().date);
  await records.save();
  assert.equal(saved.length, 1);
});

// ---- Linha do turno em edição estragada à mão na planilha ----
async function setupBroken() {
  const base = setup();
  const { records, sheets, saved, fill } = base;
  const broken = new Set();
  const load = sheets.load;
  sheets.load = async () => {
    const data = await load();
    return {
      ...data,
      records: data.records.filter((r) => !broken.has(r.id)),
      problems: [...broken].map((id) => saved.findIndex((r) => r.id === id) + 2),
      unreadableIds: [...broken],
    };
  };
  const write = sheets.save;
  const writes = [];
  sheets.save = async (id, record, options) => { writes.push(options.isNew); await write(id, record); broken.delete(record.id); };
  await records.open('x');
  fill();
  await records.save();
  const { id } = saved[0];
  records.edit(id);
  writes.length = 0;
  broken.add(id);
  return { ...base, id, writes, broken };
}

test('linha ilegível em edição: o primeiro Salvar pergunta, o segundo conserta a mesma linha', async () => {
  const { records, store, saved, id, writes } = await setupBroken();
  records.change('end', '18:00');
  await records.save();
  assert.equal(writes.length, 0);
  assert.equal(store.get().editingId, id);
  assert.match(records.confirmFor().items[0], /grava por cima/);
  assert.equal(records.hasUnsaved(), true);
  await records.save();
  assert.deepEqual(writes, [false]);
  assert.deepEqual(saved.map((r) => [r.id, r.end]), [[id, 1080]]);
  assert.deepEqual([store.get().editingId, store.get().problems, store.get().records.length], [null, [], 1]);
});

test('linha ilegível: sem mexer em nada também pergunta antes e grava', async () => {
  const { records, writes } = await setupBroken();
  await records.save();
  assert.equal(writes.length, 0);
  await records.save();
  assert.deepEqual(writes, [false]);
});

test('linha ilegível: a confirmação dada para outro aviso não vale', async () => {
  const { records, broken, writes, id } = await setupBroken();
  broken.clear();
  records.change('start', '08:00');
  records.change('end', '23:00'); // turno longo: pede confirmação
  await records.save();
  assert.ok(records.confirmFor());
  broken.add(id);
  await records.save();
  assert.equal(writes.length, 0);
  assert.match(records.confirmFor().items[0], /grava por cima/);
});

test('linha ilegível: Atualizar da planilha mantém a edição, avisa e guarda o que foi digitado', async () => {
  const { records, store, id } = await setupBroken();
  records.change('end', '18:00');
  await records.load();
  assert.equal(store.get().editingId, id);
  assert.match(store.get().warnings[0], /não consegue lê-la/);
  assert.equal(records.getDraft().end, '18:00');
  assert.equal(records.isClass(), true);
});
