// Fluxo dos registros do dia: carregar, salvar, editar e excluir. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';
import { defaultTimes, shiftTimes, suggestShift, parseTime, formatTime, formatDate, SHIFTS, validateRecord, isValidDate } from './validate.js';

const FAILURE_TEXT = {
  load: 'Não foi possível carregar os registros.',
  save: 'Não foi possível confirmar o salvamento.',
  remove: 'Não foi possível confirmar a exclusão.',
};

// Turmas ou locais já anotados, do mais recente para o mais antigo, sem repetir. A referência automática de período
// não é uma turma e fica de fora.
export function recentNotes(records, limit = 30) {
  const seen = new Map();
  [...records].sort((a, b) => (a.date === b.date ? b.start - a.start : a.date < b.date ? 1 : -1)).forEach((record) => {
    const note = String(record.note ?? '').trim();
    const key = note.toLowerCase();
    if (note && !/^Período \d/.test(note) && !seen.has(key)) seen.set(key, note);
  });
  return [...seen.values()].slice(0, limit);
}

export function createRecords({ auth, sheets, store, newId, today, now = () => new Date().toISOString() }) {
  let spreadsheetId = null;
  // Fica fora do estado para digitar sem redesenhar a tela; sobrevive a falhas e reconexões.
  let draft = null;
  let shiftChosen = false;
  // O "hoje" que a tela está usando, para perceber quando o dia vira com o app aberto.
  let seenDay = null;

  const isBusy = () => ['loading', 'saving', 'removing'].includes(store.get().status);

  // O último turno até o dia informado (data e entrada mais tardias); turnos de dias seguintes não contam.
  const lastRecord = (records, date) => records.filter((r) => r.date <= date)
    .sort((a, b) => (a.date === b.date ? b.start - a.start : a.date < b.date ? 1 : -1))[0];

  function blankDraft(date, activities = store.get().activities, records = store.get().records) {
    const active = activities.filter((a) => a.active);
    // Começa pela atividade usada por último, se ainda estiver ativa.
    const last = lastRecord(records, date);
    const chosen = active.find((a) => a.name === last?.activity) ?? active[0];
    shiftChosen = false;
    return { id: newId(), date, shift: SHIFTS[0], activity: chosen?.name ?? '', start: '', end: '', note: '' };
  }

  function resetForm(date, patch = {}) {
    draft = blankDraft(date);
    store.set({ editingId: null, confirmingId: null, errors: [], date, ...patch });
  }

  // "gate" é a autorização iniciada pelo clique, antes de qualquer espera.
  async function perform(status, action, gate, work) {
    store.set({ status, failure: null, errors: [], warnings: [], message: '' });
    try {
      await gate;
      await work();
    } catch (error) {
      store.set({
        status: 'idle',
        failure: {
          action: action.name,
          arg: action.arg,
          reauth: error instanceof ReauthRequiredError,
          text: `${FAILURE_TEXT[action.name]} ${error.message}`,
        },
      });
    }
  }

  const controller = {
    getDraft: () => draft,

    open(id) {
      spreadsheetId = id;
      draft = null;
      seenDay = today();
      store.set({
        status: 'loading', records: [], activities: [], problems: [], params: [], conversion: [], report: {}, timesheet: [], classes: [], date: seenDay, month: seenDay.slice(0, 7), loaded: false,
        editingId: null, confirmingId: null, errors: [], warnings: [], message: '', failure: null,
      });
      return controller.load();
    },

    // Ao sair da conta: nada dos registros fica na memória.
    close() {
      spreadsheetId = null;
      draft = null;
      seenDay = null;
      store.set({
        status: 'idle', records: [], activities: [], problems: [], params: [], conversion: [], report: {}, timesheet: [], classes: [], loaded: false,
        editingId: null, confirmingId: null, errors: [], warnings: [], message: '', failure: null,
      });
    },

    // A aba ficou aberta de um dia para o outro: quem estava em "hoje" passa para o novo hoje. O que já foi digitado
    // não muda de data sozinho; a pessoa é avisada. Devolve o dia anterior quando houve virada.
    refreshDay() {
      const current = today();
      if (!seenDay || current === seenDay || isBusy()) return null;
      const previous = seenDay;
      seenDay = current;
      const state = store.get();
      const patch = {};
      if (state.month === previous.slice(0, 7)) patch.month = current.slice(0, 7);
      if (state.date === previous && !state.editingId) {
        if (draft && (draft.start || draft.end || draft.note)) {
          patch.warnings = [`O dia mudou. O formulário continua em ${formatDate(previous)}: confira a data antes de salvar.`];
        } else {
          if (draft) draft.date = current;
          Object.assign(patch, { date: current, confirmingId: null, errors: [], warnings: [], message: '' });
        }
      }
      store.set(patch);
      return previous;
    },

    // Resolve com true se carregou; false se falhou (a falha fica no estado).
    load(gate = auth.ensureFresh()) {
      return perform('loading', { name: 'load' }, gate, async () => {
        const data = await sheets.load(spreadsheetId);
        // O rascunho precisa existir antes de a tela ser avisada de que há dados.
        draft ??= blankDraft(store.get().date, data.activities, data.records);
        // O catálogo pode ter ganhado atividades desde que o formulário foi aberto.
        draft.activity ||= data.activities.find((a) => a.active)?.name ?? '';
        store.set({ ...data, loaded: true, status: 'idle' });
      }).then(() => !store.get().failure);
    },

    // Atualiza o rascunho sem redesenhar; devolve-o para a tela acompanhar o turno sugerido.
    change(field, value) {
      draft[field] = value;
      if (field === 'shift') shiftChosen = true;
      const start = parseTime(draft.start);
      if (field === 'start' && !shiftChosen && start !== null) draft.shift = suggestShift(start);
      return draft;
    },

    // Toque num turno: escolhe o turno e preenche o horário padrão dele.
    pickShift(shift) {
      controller.change('shift', shift);
      Object.assign(draft, defaultTimes(shift, draft, shiftTimes(store.get().report)) ?? {});
      return draft;
    },

    // Campo "Data deste registro": fora da edição também escolhe o dia mostrado na lista.
    changeDate(date) {
      if (store.get().editingId) {
        draft.date = date;
        return;
      }
      controller.setDate(date);
    },

    setDate(date) {
      if (isBusy() || !isValidDate(date) || date === store.get().date) return;
      if (store.get().editingId) return resetForm(date, { warnings: [], message: '' });
      draft.date = date;
      store.set({ date, confirmingId: null, errors: [], warnings: [], message: '' });
    },

    setMonth(month) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) store.set({ month });
    },

    // Copia turno, atividade e horários do último lançamento para o formulário.
    repeatLast() {
      const last = lastRecord(store.get().records, store.get().date);
      if (isBusy() || !last) return;
      const known = store.get().activities.some((a) => a.active && a.name === last.activity);
      draft = {
        ...draft, shift: last.shift, start: formatTime(last.start), end: formatTime(last.end),
        activity: known ? last.activity : draft.activity,
        note: /^Período \d/.test(last.note) ? draft.note : last.note,
      };
      shiftChosen = true;
      store.set({ errors: [], warnings: [], message: '' });
    },

    edit(recordId) {
      const record = store.get().records.find((r) => r.id === recordId);
      if (isBusy() || !record) return;
      const { id, date, shift, activity, start, end, note } = record;
      draft = { id, date, shift, activity, note, start: formatTime(start), end: formatTime(end) };
      shiftChosen = true;
      store.set({ editingId: id, confirmingId: null, errors: [], warnings: [], message: '' });
    },

    cancel() {
      if (!isBusy()) resetForm(store.get().date, { warnings: [], message: '', failure: null });
    },

    askRemove(recordId) {
      if (!isBusy()) store.set({ confirmingId: recordId, message: '' });
    },

    save(pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      const isNew = store.get().editingId === null;
      const input = { ...draft };
      return perform('saving', { name: 'save' }, gate, async () => {
        // Valida contra o que está na planilha agora, não contra o que a tela mostrava.
        const data = await sheets.load(spreadsheetId);
        const { errors, warnings, record } = validateRecord(input, data);
        if (errors.length) {
          store.set({ ...data, errors, status: 'idle' });
          return;
        }
        const saved = { ...record, updatedAt: now() };
        await sheets.save(spreadsheetId, saved, { isNew });
        const records = [...data.records.filter((r) => r.id !== saved.id), saved];
        store.set({ ...data, records });
        // O dia só muda quando a pessoa muda: é comum lançar vários turnos no mesmo dia.
        const when = `${formatDate(saved.date)}, ${formatTime(saved.start)} a ${formatTime(saved.end)}`;
        resetForm(saved.date, { warnings, message: `Salvo na planilha: ${when}.`, status: 'idle' });
      });
    },

    remove(recordId, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform('removing', { name: 'remove', arg: recordId }, gate, async () => {
        await sheets.remove(spreadsheetId, recordId);
        const records = store.get().records.filter((r) => r.id !== recordId);
        const patch = { records, message: 'Registro excluído.', status: 'idle', confirmingId: null };
        if (store.get().editingId === recordId) resetForm(store.get().date, patch);
        else store.set(patch);
      });
    },

    // Chamado por clique: reabre o login se preciso e repete o que falhou.
    retry() {
      const { failure } = store.get();
      if (!failure) return Promise.resolve();
      const gate = failure.reauth ? auth.signIn() : auth.ensureFresh();
      if (failure.action === 'remove') return controller.remove(failure.arg, gate);
      return controller[failure.action](gate);
    },
  };
  return controller;
}
