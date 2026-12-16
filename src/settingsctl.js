// Fluxo dos Ajustes: atividades, parâmetros e conversão. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';
import { formatDate, parseShiftTimes } from './validate.js';
import { parseSlotInputs, removeTimesheetRow, setReportKeys, setTimesheetRow } from './timesheet.js';
import {
  PARAM_FIELDS, SettingsError, addActivity, classNameFor, parseConversionPairs, parseParam, removeClass, saveClass, setActivityActive, setConversion, setParam,
} from './settings.js';

const FAILURE_TEXT = 'Não foi possível confirmar o salvamento na planilha.';
const STALE = 'A tela não pôde ser atualizada: volte à aba Hoje e toque em "Atualizar da planilha".';

export function createSettings({ auth, sheets, store, records, sheetId }) {
  const isBusy = () => store.get().status === 'saving';

  // "gate" é a autorização iniciada pelo clique, antes de qualquer espera.
  async function perform(action, gate, work) {
    const id = sheetId();
    // Toda espera passa por aqui: se a conta mudou no meio, o que viria depois (gravar, mostrar) não acontece.
    const live = async (promise) => {
      const result = await promise;
      if (sheetId() !== id) throw new Error('A sessão acabou.');
      return result;
    };
    store.set({ status: 'saving', failure: null, errors: [], message: '' });
    try {
      await live(gate);
      const message = await work(id, live);
      // Recarrega para a tela mostrar o que ficou realmente na planilha.
      const shown = await live(records.load());
      store.set({ status: 'idle', message: shown === false ? `${message} ${STALE}` : message });
    } catch (error) {
      if (sheetId() !== id) return;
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

    addActivity(input, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'addActivity', arg: input }, gate, async (id) => {
        await sheets.updateConfig(id, 'activities', (rows) => addActivity(rows, input));
        return `Atividade "${input.name.trim()}" adicionada.`;
      });
    },

    setActivityActive({ name, active }, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'setActivityActive', arg: { name, active } }, gate, async (id) => {
        await sheets.updateConfig(id, 'activities', (rows) => setActivityActive(rows, name, active));
        return active ? `"${name}" ativada.` : `"${name}" desativada: continua nos turnos já lançados.`;
      });
    },

    // Turma nova (sem "original") ou edição de uma existente. "from": nome solto que já está em turnos, ao cadastrá-lo.
    // "renameRecords": leva o nome novo aos turnos que usavam o antigo. Sem "name", ele sai do curso, da unidade e do ID.
    saveClass({ original = null, from = null, name, course, unit, code, renameRecords = false }, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      const arg = { original, from, name, course, unit, code, renameRecords };
      const next = String(name ?? '').trim() || classNameFor({ course, unit, code });
      const old = String(original ?? from ?? '').trim();
      return perform({ name: 'saveClass', arg }, gate, async (id, live) => {
        // Ligando um nome solto a uma turma que já está no cadastro (ou repetindo depois de uma falha): só os turnos mudam.
        await live(sheets.updateConfig(id, 'classes', (rows) => (from && rows.some((r) => String(r[0]).trim() === next)
          ? rows : saveClass(rows, { name: next, course, unit, code }, original))));
        const renamed = old && renameRecords && old !== next ? await sheets.renameNote(id, old, next) : 0;
        if (renamed) records.noteRenamed?.(old, next);
        const done = original === null ? 'adicionada' : 'salva';
        return `Turma "${next}" ${done}${renamed ? `; nome trocado em ${renamed} turno${renamed === 1 ? '' : 's'}` : ''}.`;
      });
    },

    removeClass({ name }, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'removeClass', arg: { name } }, gate, async (id) => {
        await sheets.updateConfig(id, 'classes', (rows) => removeClass(rows, name));
        return `Turma "${name}" removida do cadastro: os turnos já lançados continuam como estão.`;
      });
    },

    // Cria uma vigência nova: o histórico do parâmetro não é apagado.
    saveParam({ key, text, date }, pendingGate) {
      const field = PARAM_FIELDS.find((f) => f.key === key);
      const parsed = field ? parseParam(field.kind, text) : { ok: false, error: 'Parâmetro desconhecido.' };
      if (!parsed.ok) return invalid([`${field?.label ?? 'Parâmetro'}: ${parsed.error}`]);
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'saveParam', arg: { key, text, date } }, gate, async (id) => {
        await sheets.updateConfig(id, 'params', (rows) => setParam(rows, { date, key, value: parsed.value }));
        return `${field.label} salvo, valendo a partir de ${formatDate(date)}.`;
      });
    },

    // "pairs": [{ real: "5:20", paid: "6:00" }]. Cria uma tabela nova com vigência.
    saveConversion({ date, pairs }, pendingGate) {
      const parsed = parseConversionPairs(pairs);
      if (parsed.errors.length) return invalid(parsed.errors);
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'saveConversion', arg: { date, pairs } }, gate, async (id) => {
        await sheets.updateConfig(id, 'conversion', (rows) => setConversion(rows, { date, pairs: parsed.pairs }));
        return `Tabela de conversão salva, valendo a partir de ${formatDate(date)}.`;
      });
    },

    // Dados do cabeçalho e opções da folha ("empresa", "modo"...). Valor vazio apaga a linha.
    saveReport(patch, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'saveReport', arg: patch }, gate, async (id) => {
        await sheets.updateConfig(id, 'report', (rows) => setReportKeys(rows, patch));
        return 'Dados da folha salvos.';
      });
    },

    // Horários de um dia (chave = data) ou de todos os dias com os mesmos horários (chave = os horários lançados).
    // "clear": o ajuste próprio do dia sai, para o dia passar a seguir o modelo que está sendo salvo.
    saveTimesheetRow({ key, input, label, clear }, pendingGate) {
      const parsed = parseSlotInputs(input);
      if (parsed.error) return invalid([parsed.error]);
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'saveTimesheetRow', arg: { key, input, label, clear } }, gate, async (id) => {
        await sheets.updateConfig(id, 'timesheet', (rows) => setTimesheetRow(clear ? removeTimesheetRow(rows, clear) : rows, key, parsed.slots));
        return `Horários salvos ${label}.`;
      });
    },

    removeTimesheetRow({ key, label }, pendingGate) {
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'removeTimesheetRow', arg: { key, label } }, gate, async (id) => {
        await sheets.updateConfig(id, 'timesheet', (rows) => removeTimesheetRow(rows, key));
        return `Voltou ao horário sugerido ${label}.`;
      });
    },

    // Horários padrão dos turnos (usados ao tocar num turno em Hoje).
    saveShiftTimes(input, pendingGate) {
      const parsed = parseShiftTimes(input);
      if (parsed.error) return invalid([parsed.error]);
      if (isBusy()) return Promise.resolve();
      const gate = pendingGate ?? auth.ensureFresh();
      return perform({ name: 'saveShiftTimes', arg: input }, gate, async (id) => {
        await sheets.updateConfig(id, 'report', (rows) => setReportKeys(rows, parsed.patch));
        return 'Horários dos turnos salvos.';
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
