// Fluxo do lançamento por período: prévia, confirmação e exclusão. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';
import { periodBatches, planPeriod } from './period.js';

const FAILURE_TEXT = {
  confirm: 'Não foi possível confirmar o lançamento na planilha.',
  removeBatch: 'Não foi possível confirmar a exclusão na planilha.',
};

const stale = (shown) => (shown === false ? ' A tela não pôde ser atualizada: toque em "Atualizar da planilha" na aba Um dia.' : '');

// Identifica o que a prévia vai criar: se mudar entre a prévia e a gravação, a pessoa confere de novo.
const signature = (plan) => plan.records.map((r) => `${r.id}/${r.date}/${r.shift}/${r.start}/${r.end}`).join('|');

// onLaunched: chamado depois de lançar o período, para a tela limpar o formulário.
export function createPeriods({ auth, sheets, store, data, reload, sheetId, newId, onLaunched = () => {} }) {
  const isBusy = () => store.get().status === 'working';
  const freshBatchId = () => newId().replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase();

  function plan(form, overrides, batchId, source = data()) {
    return planPeriod({ form, overrides, records: source.records, activities: source.activities, batchId });
  }

  // "gate" é a autorização iniciada pelo clique, antes de qualquer espera.
  async function perform(action, gate, work) {
    store.set({ status: 'working', failure: null, errors: [], message: '' });
    try {
      await gate;
      await work();
      store.set({ status: 'idle' });
    } catch (error) {
      store.set({
        status: 'idle',
        failure: {
          action: action.name, arg: action.arg, reauth: error instanceof ReauthRequiredError, text: `${FAILURE_TEXT[action.name]} ${error.message}`,
        },
      });
    }
  }

  const controller = {
    open() {
      store.set({ status: 'idle', preview: null, errors: [], message: '', failure: null, confirmingBatch: null });
    },

    // Mostra o que seria criado, sem gravar nada.
    preview(form) {
      if (isBusy()) return;
      const batchId = freshBatchId();
      const copy = { ...form, weekdays: [...form.weekdays], slots: form.slots.map((slot) => ({ ...slot })) };
      const result = plan(copy, {}, batchId);
      if (result.errors.length > 0) {
        store.set({ preview: null, errors: result.errors, message: '', failure: null });
        return;
      }
      store.set({ preview: { form: copy, overrides: {}, batchId, plan: result }, errors: [], message: '', failure: null });
    },

    // Marca ou desmarca um dia da prévia (por exemplo, um feriado local).
    toggleDay(date, on) {
      const { preview } = store.get();
      if (!preview || isBusy()) return;
      const overrides = { ...preview.overrides, [date]: on };
      store.set({ preview: { ...preview, overrides, plan: plan(preview.form, overrides, preview.batchId) }, message: '' });
    },

    discardPreview() {
      store.set({ preview: null, errors: [], message: '' });
    },

    // Relê a planilha, refaz a prévia e só grava se ela continua igual à que a pessoa viu.
    confirm(pendingGate) {
      const { preview } = store.get();
      if (!preview || isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'confirm' }, gate, async () => {
        const fresh = await sheets.load(sheetId());
        const current = plan(preview.form, preview.overrides, preview.batchId, fresh);
        if (current.errors.length > 0) {
          store.set({ errors: current.errors, preview: null });
          return;
        }
        if (current.records.length === 0) {
          store.set({ errors: ['Nenhum turno para lançar: todos os dias estão desmarcados ou já têm turno.'] });
          return;
        }
        if (signature(current) !== signature(preview.plan)) {
          store.set({
            preview: { ...preview, plan: current },
            message: 'A planilha mudou desde a prévia. Confira os turnos e confirme de novo.',
          });
          return;
        }
        await sheets.saveMany(sheetId(), current.records);
        const shown = await reload();
        // Conta o que a prévia mostrou, mesmo se uma repetição pulou turnos que já estavam gravados.
        const count = current.records.length;
        store.set({ preview: null, message: `${count} ${count === 1 ? 'turno lançado' : 'turnos lançados'}.${stale(shown)}` });
        onLaunched();
      });
    },

    askRemove(batchId) {
      if (!isBusy()) store.set({ confirmingBatch: batchId, message: '' });
    },

    removeBatch(batchId, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'removeBatch', arg: batchId }, gate, async () => {
        const batch = periodBatches(data().records).find((b) => b.id === batchId);
        const removed = batch ? await sheets.removeMany(sheetId(), batch.ids) : 0;
        const shown = await reload();
        const message = removed === 0
          ? 'Esse período já não está na planilha.'
          : `Período excluído: ${removed} ${removed === 1 ? 'turno apagado' : 'turnos apagados'}.`;
        store.set({ confirmingBatch: null, message: `${message}${stale(shown)}` });
      });
    },

    // Chamado por clique: reabre o login se preciso e repete o que falhou.
    retry() {
      const { failure } = store.get();
      if (!failure) return Promise.resolve();
      const gate = failure.reauth ? auth.signIn() : auth.ensureFresh();
      return failure.action === 'removeBatch' ? controller.removeBatch(failure.arg, gate) : controller.confirm(gate);
    },
  };
  return controller;
}
