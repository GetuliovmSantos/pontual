// Fluxo dos registros do dia: carregar, salvar, editar e excluir. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';
import { classNameFor, findClass, saveClass } from './settings.js';
import { confirmChecks, defaultTimes, shiftTimes, suggestShift, parseTime, formatTime, formatDate, SHIFTS, validateRecord, isValidDate } from './validate.js';

const FAILURE_TEXT = {
  load: 'Não foi possível carregar os registros.',
  save: 'Não foi possível confirmar o salvamento. Toque em "Tentar de novo": se o turno já estiver salvo, ele não será repetido.',
  remove: 'Não foi possível confirmar a exclusão.',
  undoRemove: 'Não foi possível desfazer a exclusão.',
  renameNotes: 'Não foi possível trocar o nome nos outros turnos.',
  retryClass: 'Não foi possível cadastrar a turma.',
};

// Versão de um registro: se mudar entre abrir a edição e salvar, outro aparelho (ou a planilha) mexeu nele.
const versionOf = (r) => JSON.stringify([r.date, r.shift, r.activity, r.type, r.start, r.end, r.note, r.updatedAt]);
// O formulário diz o mesmo que o registro já gravado?
const sameContent = (record, input) => record.date === input.date && record.shift === input.shift && record.activity === input.activity
  && record.start === parseTime(input.start) && record.end === parseTime(input.end) && record.note === String(input.note ?? '').trim();

const sameNote = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const isPeriodRef = (note) => /^Período \d/.test(note);
const NO_CLASS_CHOSEN = 'Escolha a turma ou cadastre uma.';
const GONE = 'Este turno não está mais na planilha: foi excluído em outro aparelho ou a linha mudou. '
  + 'O que você digitou continua no formulário; toque em Salvar para lançar como turno novo.';
const BROKEN = 'A linha deste turno foi alterada direto na planilha e o app não consegue lê-la.';
const HALF_CLASS = 'Para cadastrar a turma, preencha o curso e a unidade curricular, ou toque em "Não cadastrar".';
// Releitura ao voltar para o app: no máximo uma por minuto.
const REFRESH_EVERY_MS = 60 * 1000;
export function createRecords({ auth, sheets, store, newId, today, now = () => new Date().toISOString(), clock = Date.now }) {
  let spreadsheetId = null;
  // Quantas ações (carregar, salvar...) já começaram, e quando foi a última leitura: a releitura silenciosa confere os dois.
  let actions = 0;
  let lastRead = 0;
  // Trocada ao entrar e ao sair: o que ficou pendente de outra sessão não grava nem mostra mais nada.
  // "running" conta as operações em andamento (um recarregamento no meio não libera o botão Salvar).
  let session = { running: 0 };
  // Fica fora do estado para digitar sem redesenhar a tela; sobrevive a falhas e reconexões.
  let draft = null;
  let shiftChosen = false;
  // Como estava o turno quando a edição foi aberta.
  let opened = new Set();
  let original = null;
  // O "hoje" que a tela está usando, para perceber quando o dia vira com o app aberto.
  let seenDay = null;
  // Assinatura do que o app já perguntou antes de salvar: o segundo toque em Salvar, com o mesmo conteúdo, grava.
  let asked = null;
  const signatureOf = (input) => JSON.stringify([input.date, input.shift, input.start, input.end, input.activity,
    Boolean(input.adding), input.course, input.unit, input.code]);
  const NO_CLASS = { course: '', unit: '', code: '', adding: null };
  const registered = (classes, name) => classes.some((c) => sameNote(c.name, name));
  // O tipo do turno que já existe vale enquanto a atividade não muda.
  const typeOf = (previous, activity, activities) => (previous && previous.activity === activity
    ? previous.type
    : activities.find((a) => a.name === activity)?.type);

  // A linha existe, mas não dá para ler: é diferente de o turno ter sido excluído.
  const unreadable = (data, id) => Boolean(id) && (data.unreadableIds ?? []).includes(id);

  const isBusy = () => session.running > 0 || ['loading', 'saving', 'removing'].includes(store.get().status);

  // O último turno até o dia informado (data e entrada mais tardias); turnos de dias seguintes não contam.
  const lastRecord = (records, date) => records.filter((r) => r.date <= date)
    .sort((a, b) => (a.date === b.date ? b.start - a.start : a.date < b.date ? 1 : -1))[0];

  // Os horários que o turno tem por padrão (os de Ajustes, ou os do app).
  const defaultsFor = (shift, report = store.get().report) => {
    const [start, end] = shiftTimes(report)[shift] ?? ['', ''];
    return { start, end };
  };

  // Abre já no primeiro turno livre do dia (Manhã, senão Tarde, senão Noite), com o horário padrão dele: só conferir e salvar.
  function blankDraft(date, activities = store.get().activities, records = store.get().records, report = store.get().report) {
    const active = activities.filter((a) => a.active);
    // Começa pela atividade usada por último, se ainda estiver ativa.
    const last = lastRecord(records, date);
    const chosen = active.find((a) => a.name === last?.activity) ?? active[0];
    const taken = new Set(records.filter((r) => r.date === date).map((r) => r.shift));
    const shift = SHIFTS.find((name) => !taken.has(name)) ?? SHIFTS[0];
    shiftChosen = false;
    return { id: newId(), date, shift, activity: chosen?.name ?? '', ...defaultsFor(shift, report), note: '', ...NO_CLASS };
  }

  // Ao desistir de uma ação, o "Tentar de novo" dela sai junto (senão o botão fica sem efeito).
  const failureExcept = (action) => (store.get().failure?.action === action ? null : store.get().failure);

  function resetForm(date, patch = {}) {
    draft = blankDraft(date);
    store.set({ editingId: null, confirmingId: null, errors: [], date, ...patch });
  }

  // O turno aberto para edição sumiu da planilha: vira um lançamento novo, com o que já foi digitado.
  function leaveRemoved(data) {
    draft.id = newId();
    const date = isValidDate(draft.date) ? draft.date : store.get().date;
    draft.date = date;
    store.set({ ...data, date, editingId: null, confirmingId: null, errors: [], warnings: [GONE], message: '', confirm: null, status: 'idle' });
  }

  // Cadastra a turma depois de o turno já estar salvo. A falha fica à parte: repetir nunca regrava o turno.
  async function registerClass(id, cls) {
    try {
      let rows = [];
      await sheets.updateConfig(id, 'classes', (current) => {
        rows = current.some((row) => sameNote(row[0], cls.name)) ? current : saveClass(current, cls);
        return rows;
      });
      const text = (cell) => String(cell ?? '').trim();
      const classes = rows.filter((row) => text(row[0]))
        .map(([name, course, unit, code]) => ({ name: text(name), course: text(course), unit: text(unit), code: text(code) }));
      return { classes, classPending: null };
    } catch (error) {
      return { classPending: { ...cls, error: error.message } };
    }
  }

  // "gate" é a autorização iniciada pelo clique, antes de qualquer espera.
  async function perform(status, action, gate, work) {
    const mine = session;
    const id = spreadsheetId;
    // Toda espera passa por aqui: se a sessão acabou no meio, o que viria depois (gravar, mostrar) não acontece.
    const live = async (promise) => {
      const result = await promise;
      if (mine !== session) throw new Error('A sessão acabou.');
      return result;
    };
    mine.running += 1;
    actions += 1;
    store.set({ status, failure: null, errors: [], warnings: [], message: '' });
    try {
      await live(gate);
      await work(id, live);
    } catch (error) {
      if (mine !== session) return;
      store.set({
        status: 'idle',
        failure: {
          action: action.name,
          arg: action.arg,
          reauth: error instanceof ReauthRequiredError,
          text: `${FAILURE_TEXT[action.name]} ${error.message}`,
        },
      });
    } finally {
      mine.running -= 1;
    }
  }

  const controller = {
    getDraft: () => draft,

    open(id) {
      spreadsheetId = id;
      session = { running: 0 };
      draft = null;
      seenDay = today();
      store.set({
        status: 'loading', records: [], activities: [], problems: [], unreadableIds: [], configProblems: [], params: [], conversion: [], report: {}, timesheet: [], classes: [], date: seenDay, month: seenDay.slice(0, 7), loaded: false,
        editingId: null, confirmingId: null, errors: [], warnings: [], message: '', failure: null, confirm: null, undo: null, renameAsk: null, classPending: null,
      });
      return controller.load();
    },

    // Ao sair da conta: nada dos registros fica na memória.
    close() {
      spreadsheetId = null;
      session = { running: 0 };
      draft = null;
      seenDay = null;
      store.set({
        status: 'idle', records: [], activities: [], problems: [], unreadableIds: [], configProblems: [], params: [], conversion: [], report: {}, timesheet: [], classes: [], loaded: false,
        editingId: null, confirmingId: null, errors: [], warnings: [], message: '', failure: null, classPending: null,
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
        if (draft && controller.hasUnsaved()) {
          patch.warnings = [`O dia mudou. O formulário continua em ${formatDate(previous)}: confira a data antes de salvar.`];
        } else {
          if (draft) draft.date = current;
          Object.assign(patch, { date: current, confirmingId: null, errors: [], warnings: [], message: '' });
        }
      }
      store.set(patch);
      return previous;
    },

    // Há algo digitado no formulário que ainda não foi para a planilha? (Aviso antes de fechar ou sair.)
    hasUnsaved() {
      if (!draft) return false;
      if (draft.course || draft.unit || draft.code) return true;
      const { editingId } = store.get();
      if (unreadable(store.get(), editingId)) return true;
      const saved = store.get().records.find((record) => record.id === draft.id);
      // Os horários que vieram do padrão do turno não contam como "algo digitado".
      if (!saved) {
        const { start, end } = defaultsFor(draft.shift);
        const untouched = (!draft.start && !draft.end) || (draft.start === start && draft.end === end);
        return Boolean(draft.note || !untouched);
      }
      return draft.date !== saved.date || draft.shift !== saved.shift || draft.activity !== saved.activity
        || draft.start !== formatTime(saved.start) || draft.end !== formatTime(saved.end) || draft.note !== saved.note;
    },

    // A pergunta de confirmação pendente, se ainda vale para o que está no formulário.
    confirmFor() {
      const { confirm } = store.get();
      return confirm && draft && confirm.signature === signatureOf(draft) ? confirm : null;
    },

    // Some o aviso de "salvo" assim que a pessoa começa outro lançamento (sem redesenhar a tela). Devolve true se havia.
    dismissMessage() {
      const state = store.get();
      if (!state.message) return false;
      state.message = '';
      state.undo = null;
      return true;
    },

    // Ao voltar para o app: relê a planilha em silêncio, para o que foi lançado em outro aparelho aparecer. Nunca
    // abre popup, nunca mostra falha e nunca atropela o que a pessoa está fazendo.
    async refreshData() {
      const state = store.get();
      if (!spreadsheetId || !state.loaded || isBusy() || controller.hasUnsaved() || state.editingId || state.confirmingId) return false;
      if (!auth.isFresh?.() || clock() - lastRead < REFRESH_EVERY_MS) return false;
      const mine = session;
      const startedAt = actions;
      lastRead = clock();
      try {
        const data = await sheets.load(spreadsheetId);
        // Se algo começou no meio (salvar, excluir...), esta leitura já pode estar velha.
        if (mine !== session || actions !== startedAt || isBusy()) return false;
        store.set(data);
        return true;
      } catch {
        return false;
      }
    },

    // Resolve com true se carregou; false se falhou (a falha fica no estado).
    load(gate = auth.ensureFresh()) {
      return perform('loading', { name: 'load' }, gate, async (id, live) => {
        const data = await live(sheets.load(id));
        // O rascunho precisa existir antes de a tela ser avisada de que há dados.
        draft ??= blankDraft(store.get().date, data.activities, data.records, data.report);
        // O catálogo pode ter ganhado atividades desde que o formulário foi aberto.
        draft.activity ||= data.activities.find((a) => a.active)?.name ?? '';
        lastRead = clock();
        const { editingId } = store.get();
        if (unreadable(data, editingId)) store.set({ ...data, loaded: true, status: 'idle', warnings: [`${BROKEN} O que está no formulário continua: toque em Salvar para conferir e gravar por cima.`] });
        else if (editingId && !data.records.some((r) => r.id === editingId)) leaveRemoved({ ...data, loaded: true });
        else store.set({ ...data, loaded: true, status: 'idle' });
      }).then(() => !store.get().failure);
    },

    // Só aula em sala tem turma.
    isClass() {
      const state = store.get();
      if (!draft) return false;
      const stored = state.records.find((record) => record.id === draft.id) ?? (original?.id === draft.id ? original : undefined);
      return typeOf(stored, draft.activity, state.activities) === 'Sala';
    },

    // Cadastro pedido no lançamento de vários dias, depois de os turnos já estarem gravados.
    async addClass(cls) {
      const mine = session;
      const patch = await registerClass(spreadsheetId, cls);
      if (mine === session) store.set(patch);
      return !patch.classPending;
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
      if (isBusy() || !isValidDate(date)) return;
      if (store.get().editingId) return resetForm(date, { warnings: [], message: '' });
      if (date === store.get().date) return;
      draft.date = date;
      store.set({ date, confirmingId: null, errors: [], warnings: [], message: '' });
    },

    setMonth(month) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) store.set({ month });
    },

    // Copia turno, atividade e horários do último lançamento para o formulário e diz o que copiou.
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
      const what = [`${last.shift}, ${formatTime(last.start)} a ${formatTime(last.end)}`, draft.activity, draft.note].filter(Boolean).join(' · ');
      // infoMessage = o texto que é só informação; qualquer outra mensagem depois volta a ser "Pronto".
      const message = `Copiado de ${formatDate(last.date)}: ${what}. Ainda não salvou: confira e salve.`;
      store.set({ errors: [], warnings: [], infoMessage: message, message });
    },

    // "Voltar para hoje": o dia mostrado deixa de ser outro dia.
    isToday: () => store.get().date === today(),
    goToday() {
      controller.setDate(today());
    },

    edit(recordId) {
      const record = store.get().records.find((r) => r.id === recordId);
      if (isBusy() || !record) return;
      const { id, date, shift, activity, start, end, note } = record;
      draft = { id, date, shift, activity, note, start: formatTime(start), end: formatTime(end), ...NO_CLASS };
      shiftChosen = true;
      opened = new Set([versionOf(record)]);
      original = record;
      store.set({ editingId: id, confirmingId: null, errors: [], warnings: [], message: '', undo: null });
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
      return perform('saving', { name: 'save' }, gate, async (id, live) => {
        // Valida contra o que está na planilha agora, não contra o que a tela mostrava.
        const data = await live(sheets.load(id));
        let stored = data.records.find((r) => r.id === input.id);
        const broken = !isNew && !stored && unreadable(data, input.id);
        if (broken) stored = original;
        if (!isNew && !stored) return leaveRemoved(data);
        // Só aula em sala tem turma: em atividade extra fica o que o turno já tinha como extra.
        if (typeOf(stored, input.activity, data.activities) === 'Extra') input.note = !isNew && stored?.type === 'Extra' ? stored.note : '';
        // Já está gravado assim (a resposta se perdeu): é a mesma gravação, sem gravar de novo.
        const same = !broken && Boolean(stored) && sameContent(stored, input);
        // Cadastro pedido no formulário: o nome da turma sai do curso, da unidade e do ID.
        const adding = typeOf(stored, input.activity, data.activities) === 'Sala' && Boolean(input.adding);
        const completeClass = adding && String(input.course ?? '').trim() !== '' && String(input.unit ?? '').trim() !== '';
        const already = completeClass ? findClass(data.classes ?? [], input) : null;
        if (completeClass) input.note = already?.name ?? classNameFor(input);
        // Turno novo com o ID de um já gravado e outro conteúdo: é outro turno e não pode escrever por cima.
        if (isNew && stored && !same) {
          input.id = draft.id = newId();
          stored = undefined;
        }
        if (!isNew && !broken && stored && !same && !opened.has(versionOf(stored))) {
          store.set({ ...data, errors: ['Este turno foi alterado em outro aparelho. Toque em Cancelar para ver a versão atual.'], status: 'idle', confirm: null });
          return;
        }
        const { errors, record } = validateRecord(input, data);
        // Aula em sala sempre tem turma: sem ela, as horas não entram em curso nenhum no relatório.
        if (typeOf(stored, input.activity, data.activities) === 'Sala') {
          const note = String(input.note ?? '').trim();
          if (adding && !completeClass) errors.push(HALF_CLASS);
          else if (!note || isPeriodRef(note)) errors.push(NO_CLASS_CHOSEN);
        }
        if (errors.length) {
          store.set({ ...data, errors, status: 'idle', confirm: null });
          return;
        }
        // Parece erro? Pergunta uma vez; o segundo toque em Salvar, com o mesmo conteúdo, grava.
        const checks = confirmChecks(input, data.records, today());
        const isNewClass = completeClass && !already && !registered(data.classes ?? [], record.note);
        if (broken) checks.unshift(`${BROKEN} Salvar grava por cima dela.`);
        const signature = signatureOf(input);
        // A confirmação vale para os avisos que a pessoa viu: um aviso novo pergunta de novo.
        const answer = JSON.stringify([signature, checks]);
        if (checks.length > 0 && asked !== answer && !same) {
          asked = answer;
          store.set({ ...data, errors: [], warnings: [], message: '', status: 'idle', confirm: { signature, items: checks } });
          return;
        }
        asked = null;
        const before = isNew ? null : stored;
        const saved = same ? stored : { ...record, updatedAt: now() };
        // Versão que esta tela vai tentar gravar: se a resposta se perder, ela não é de outro aparelho.
        if (!isNew) opened.add(versionOf(saved));
        if (!same) await live(sheets.save(id, saved, { isNew }));
        const records = [...data.records.filter((r) => r.id !== saved.id), saved];
        // A linha consertada sai da lista das ilegíveis.
        const fixed = broken ? data.unreadableIds.indexOf(saved.id) : -1;
        const left = (list) => list.filter((item, index) => index !== fixed);
        store.set({ ...data, records, ...(broken ? { problems: left(data.problems), unreadableIds: left(data.unreadableIds) } : {}) });
        // O dia só muda quando a pessoa muda: é comum lançar vários turnos no mesmo dia. O Mês passa a mostrar o mês do
        // turno salvo, para ele não "sumir" quando a data é de outro mês.
        const when = `${formatDate(saved.date)}, ${formatTime(saved.start)} a ${formatTime(saved.end)}`;
        // Corrigiu um nome que não está no cadastro: pergunta se troca nos outros turnos. Escolher outra turma cadastrada
        // é mudar este turno de turma, e não renomear.
        const oldNote = String(before?.note ?? '').trim();
        const others = oldNote && !isPeriodRef(oldNote) && !sameNote(saved.note, oldNote) && !registered(data.classes ?? [], oldNote)
          ? records.filter((r) => sameNote(r.note, oldNote)).length : 0;
        const classPatch = isNewClass
          ? await live(registerClass(id, { name: saved.note, course: input.course, unit: input.unit, code: input.code ?? '' }))
          : { classPending: null };
        const classDone = isNewClass && !classPatch.classPending ? ` Turma "${saved.note}" cadastrada.` : '';
        resetForm(saved.date, {
          ...classPatch,
          renameAsk: others > 0 ? { from: oldNote, to: saved.note, count: others } : null,
          warnings: [], message: `Salvo na planilha: ${when}.${classDone}`, status: 'idle', confirm: null, undo: null, month: saved.date.slice(0, 7),
        });
      });
    },

    remove(recordId, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      const { failure, records: listed } = store.get();
      const retrying = failure?.action === 'remove' && failure.arg === recordId;
      const shown = listed.find((r) => r.id === recordId) ?? null;
      return perform('removing', { name: 'remove', arg: recordId }, gate, async (id, live) => {
        // O que a planilha tinha na hora (não o que a tela mostrava); null se outro aparelho já tinha excluído.
        // Numa repetição, null também pode ser a primeira tentativa que deu certo: vale o turno da tela.
        const removed = (await live(sheets.remove(id, recordId))) ?? (retrying ? shown : null);
        const records = store.get().records.filter((r) => r.id !== recordId);
        // O registro excluído fica só na memória, para "Desfazer" logo em seguida (nada vai para o navegador).
        const message = removed === null ? 'Esse turno já tinha sido excluído.' : 'Registro excluído.';
        const patch = { records, message, status: 'idle', confirmingId: null, undo: removed || null };
        if (store.get().editingId === recordId) resetForm(store.get().date, patch);
        else store.set(patch);
      });
    },

    // A turma foi renomeada com um turno dela aberto em edição: não é "outro aparelho".
    noteRenamed(from, to) {
      const { editingId, records } = store.get();
      const record = records.find((r) => r.id === editingId);
      if (!record || !draft || !sameNote(record.note, from)) return;
      const next = String(to).trim();
      opened.add(versionOf({ ...record, note: next }));
      if (sameNote(draft.note, from)) draft.note = next;
    },

    // Troca o nome da turma nos outros turnos que tinham o nome antigo (depois de editar um turno).
    renameNotes(pendingGate) {
      const { renameAsk } = store.get();
      if (isBusy() || !renameAsk) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform('saving', { name: 'renameNotes' }, gate, async (id, live) => {
        const changed = await live(sheets.renameNote(id, renameAsk.from, renameAsk.to));
        controller.noteRenamed(renameAsk.from, renameAsk.to);
        const data = await live(sheets.load(id));
        store.set({ ...data, renameAsk: null, message: `Nome trocado em ${changed} turno${changed === 1 ? '' : 's'}.`, status: 'idle' });
      });
    },

    // "Tentar cadastrar de novo": só a turma, o turno já está salvo.
    retryClass(pendingGate) {
      const { classPending } = store.get();
      if (isBusy() || !classPending) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform('saving', { name: 'retryClass' }, gate, async (id, live) => {
        const { error, ...cls } = classPending;
        const patch = await live(registerClass(id, cls));
        store.set({ ...patch, status: 'idle', message: patch.classPending ? '' : `Turma "${cls.name}" cadastrada.` });
      });
    },

    skipClass() {
      store.set({ classPending: null, failure: failureExcept('retryClass') });
    },

    dismissRename() {
      store.set({ renameAsk: null, failure: failureExcept('renameNotes') });
    },

    // Devolve à planilha o registro que acabou de ser excluído (mesmo ID, mesmos dados).
    undoRemove(pendingGate) {
      const { undo } = store.get();
      if (isBusy() || !undo) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform('saving', { name: 'undoRemove' }, gate, async (id, live) => {
        const data = await live(sheets.load(id));
        const { errors } = validateRecord({
          id: undo.id, date: undo.date, shift: undo.shift, activity: undo.activity, start: formatTime(undo.start), end: formatTime(undo.end), note: undo.note,
        }, data);
        if (errors.length) {
          store.set({ ...data, errors: [`Não deu para desfazer: ${errors[0]}`], status: 'idle', undo: null, message: '' });
          return;
        }
        await live(sheets.save(id, undo, { isNew: true }));
        store.set({ ...data, records: [...data.records.filter((r) => r.id !== undo.id), undo], undo: null, message: 'Registro de volta.', status: 'idle' });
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
