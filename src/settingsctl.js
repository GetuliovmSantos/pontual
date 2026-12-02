// Fluxo dos Ajustes: atividades, parâmetros e conversão. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';
import { formatDate } from './validate.js';
import {
  PARAM_FIELDS, SettingsError, addActivity, parseConversionPairs, parseParam, setActivityActive, setConversion, setParam,
} from './settings.js';

const FAILURE_TEXT = 'Não foi possível confirmar o salvamento na planilha.';

export function createSettings({ auth, sheets, store, records, sheetId }) {
  const isBusy = () => store.get().status === 'saving';

  // "gate" é a autorização iniciada pelo clique, antes de qualquer espera.
  async function perform(action, gate, work) {
    store.set({ status: 'saving', failure: null, errors: [], message: '' });
    try {
      await gate;
      const message = await work();
      // Recarrega para a tela mostrar o que ficou realmente na planilha.
      await records.load();
      store.set({ status: 'idle', message });
    } catch (error) {
      if (error instanceof SettingsError) {
        store.set({ status: 'idle', errors: [error.message] });
        return;
      }
      store.set({
        status: 'idle',
        failure: {
          action: action.name, arg: action.arg, reauth: error instanceof ReauthRequiredError, text: `${FAILURE_TEXT} ${error.message}`,
        },
      });
    }
  }

  const invalid = (errors) => { store.set({ errors, message: '', failure: null }); return Promise.resolve(); };

  const controller = {
    open() {
      store.set({ status: 'idle', errors: [], message: '', failure: null });
    },

    addActivity(input, gate = auth.ensureFresh()) {
      if (isBusy()) return Promise.resolve();
      return perform({ name: 'addActivity', arg: input }, gate, async () => {
        await sheets.updateConfig(sheetId(), 'activities', (rows) => addActivity(rows, input));
        return `Atividade "${input.name.trim()}" adicionada.`;
      });
    },

    setActivityActive({ name, active }, gate = auth.ensureFresh()) {
      if (isBusy()) return Promise.resolve();
      return perform({ name: 'setActivityActive', arg: { name, active } }, gate, async () => {
        await sheets.updateConfig(sheetId(), 'activities', (rows) => setActivityActive(rows, name, active));
        return active ? `"${name}" ativada.` : `"${name}" desativada: continua nos turnos já lançados.`;
      });
    },

    // Cria uma vigência nova: o histórico do parâmetro não é apagado.
    saveParam({ key, text, date }, gate = auth.ensureFresh()) {
      const field = PARAM_FIELDS.find((f) => f.key === key);
      const parsed = field ? parseParam(field.kind, text) : { ok: false, error: 'Parâmetro desconhecido.' };
      if (!parsed.ok) return invalid([`${field?.label ?? 'Parâmetro'}: ${parsed.error}`]);
      if (isBusy()) return Promise.resolve();
      return perform({ name: 'saveParam', arg: { key, text, date } }, gate, async () => {
        await sheets.updateConfig(sheetId(), 'params', (rows) => setParam(rows, { date, key, value: parsed.value }));
        return `${field.label} salvo, valendo a partir de ${formatDate(date)}.`;
      });
    },

    // "pairs": [{ real: "5:20", paid: "6:00" }]. Cria uma tabela nova com vigência.
    saveConversion({ date, pairs }, gate = auth.ensureFresh()) {
      const parsed = parseConversionPairs(pairs);
      if (parsed.errors.length) return invalid(parsed.errors);
      if (isBusy()) return Promise.resolve();
      return perform({ name: 'saveConversion', arg: { date, pairs } }, gate, async () => {
        await sheets.updateConfig(sheetId(), 'conversion', (rows) => setConversion(rows, { date, pairs: parsed.pairs }));
        return `Tabela de conversão salva, valendo a partir de ${formatDate(date)}.`;
      });
    },

    // Chamado por clique: reabre o login se preciso e repete o que falhou.
    retry() {
      const { failure } = store.get();
      if (!failure) return Promise.resolve();
      const gate = failure.reauth ? auth.signIn() : auth.ensureFresh();
      return controller[failure.action](failure.arg, gate);
    },
  };
  return controller;
}
