// Fluxo do lançamento por período: prévia, confirmação e exclusão. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';
import { periodBatches, planPeriod } from './period.js';
import { classNameFor, findClass } from './settings.js';

const FAILURE_TEXT = {
  confirm: 'Não foi possível confirmar o lançamento na planilha.',
  removeBatch: 'Não foi possível confirmar a exclusão na planilha.',
};

const stale = (shown) => (shown === false ? ' A tela não pôde ser atualizada: toque em "Atualizar da planilha" na aba Um dia.' : '');

// Identifica o que a prévia vai criar: se mudar entre a prévia e a gravação, a pessoa confere de novo.
const signature = (plan) => plan.records.map((r) => `${r.id}/${r.date}/${r.shift}/${r.start}/${r.end}`).join('|');

// Os dias vão em ordem: remarcar um dia da semana não conta como formulário mudado.
const copyForm = (form) => ({ ...form, weekdays: [...form.weekdays].sort(), slots: form.slots.map((slot) => ({ ...slot })) });

// onLaunched: chamado depois de lançar o período, para a tela limpar o formulário.
export function createPeriods({ auth, sheets, store, data, reload, sheetId, newId, onLaunched = () => {}, addClass = async () => true }) {
  const isBusy = () => store.get().status === 'working';
  const freshBatchId = () => newId().replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase();

  function plan(form, overrides, batchId, source = data()) {
    return planPeriod({ form, overrides, records: source.records, activities: source.activities, batchId });
  }

  const isClass = (form) => data().activities.find((a) => a.name === form.activity)?.type === 'Sala';
  const asksClass = (form) => Boolean(form.adding) && isClass(form);
  const complete = (form) => String(form.course ?? '').trim() !== '' && String(form.unit ?? '').trim() !== '';

  // Com cadastro pedido, a turma dos turnos é a que sai do curso, da unidade e do ID.
  function normalized(form) {
    const copy = copyForm(form);
    if (asksClass(copy) && complete(copy)) copy.label = findClass(data().classes ?? [], copy)?.name ?? classNameFor(copy);
    return copy;
  }

  // Turma nova pedida no formulário (só em aula em sala, e se ainda não estiver no cadastro).
  function newClass(form) {
    if (!asksClass(form) || findClass(data().classes ?? [], form)) return null;
    const [course, unit, code] = [form.course, form.unit, form.code].map((value) => String(value ?? '').trim());
    return { name: form.label, course, unit, code };
  }

  // Fora da conta não há planilha, e ler o id lança.
  const openSheet = () => { try { return sheetId(); } catch { return null; } };

  // "gate" é a autorização iniciada pelo clique, antes de qualquer espera.
  // "alive" interrompe o trabalho se a pessoa saiu ou trocou de planilha durante uma espera.
  async function perform(action, gate, work) {
    const id = openSheet();
    const alive = () => { if (openSheet() !== id) throw new Error('A planilha aberta mudou.'); };
    store.set({ status: 'working', failure: null, errors: [], message: '' });
    try {
      await gate;
      alive();
      await work(id, alive);
      if (openSheet() === id) store.set({ status: 'idle' });
    } catch (error) {
      // O que sobrou da sessão anterior não aparece na tela da atual.
      if (openSheet() !== id) return;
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
      const copy = normalized(form);
      const result = plan(copy, {}, batchId);
      if (asksClass(copy) && !complete(copy)) {
        result.errors.push('Para cadastrar a turma, preencha o curso e a unidade curricular, ou toque em "Não cadastrar".');
      } else if (isClass(copy) && !String(copy.label ?? '').trim()) {
        result.errors.push('Escolha a turma ou cadastre uma.');
      }
      if (result.errors.length > 0) {
        store.set({ preview: null, errors: result.errors, message: '', failure: null });
        return;
      }
      store.set({ preview: { form: copy, overrides: {}, batchId, plan: result }, errors: [], message: '', failure: null });
    },

    // Marca ou desmarca um dia da prévia (por exemplo, um feriado local).
    toggleDay(date, on) {
      const { preview, failure } = store.get();
      // Sem resposta da gravação, os turnos podem já estar na planilha: a prévia fica como foi confirmada.
      if (!preview || isBusy() || failure?.action === 'confirm') return;
      const overrides = { ...preview.overrides, [date]: on };
      store.set({ preview: { ...preview, overrides, plan: plan(preview.form, overrides, preview.batchId) }, message: '' });
    },

    discardPreview() {
      store.set({ preview: null, errors: [], message: '', failure: null });
    },

    // Relê a planilha, refaz a prévia e só grava se ela continua igual à que a pessoa viu.
    // "form" é o que está digitado agora: se mudou depois da prévia, refaz a prévia e não grava.
    confirm(pendingGate, form) {
      const { preview } = store.get();
      if (!preview || isBusy()) return Promise.resolve();
      if (form && JSON.stringify(normalized(form)) !== JSON.stringify(preview.form)) {
        controller.preview(form);
        if (store.get().preview) store.set({ message: 'O formulário mudou: confira a nova prévia.' });
        return Promise.resolve();
      }
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'confirm' }, gate, async (id, alive) => {
        const fresh = await sheets.load(id);
        alive();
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
        await sheets.saveMany(id, current.records);
        alive();
        const shown = await reload();
        alive();
        // Conta o que a prévia mostrou, mesmo se uma repetição pulou turnos que já estavam gravados.
        const count = current.records.length;
        const cls = newClass(preview.form);
        const registered = cls ? await addClass(cls) : false;
        alive();
        const about = !cls ? '' : registered ? ` Turma "${cls.name}" cadastrada.` : ` A turma "${cls.name}" não foi cadastrada: veja a aba Um dia.`;
        store.set({ preview: null, message: `${count} ${count === 1 ? 'turno lançado' : 'turnos lançados'}.${about}${stale(shown)}` });
        onLaunched();
      });
    },

    askRemove(batchId) {
      if (!isBusy()) store.set({ confirmingBatch: batchId, message: '' });
    },

    removeBatch(batchId, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'removeBatch', arg: batchId }, gate, async (id, alive) => {
        const batch = periodBatches(data().records).find((b) => b.id === batchId);
        const removed = batch ? await sheets.removeMany(id, batch.ids) : 0;
        alive();
        const shown = await reload();
        alive();
        const message = removed === 0
          ? 'Esse período já não está na planilha.'
          : `Período excluído: ${removed} ${removed === 1 ? 'turno apagado' : 'turnos apagados'}.`;
        store.set({ confirmingBatch: null, message: `${message}${stale(shown)}` });
      });
    },

    // Chamado por clique: reabre o login se preciso e repete o que falhou.
    retry(form) {
      const { failure } = store.get();
      if (!failure) return Promise.resolve();
      const gate = failure.reauth ? auth.signIn() : auth.ensureFresh();
      return failure.action === 'removeBatch' ? controller.removeBatch(failure.arg, gate) : controller.confirm(gate, form);
    },
  };
  return controller;
}
