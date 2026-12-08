// Fluxo de acesso: entrar, localizar ou criar a planilha. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';

export function createApp({ auth, drive, store, onReady = () => {}, onSignedOut = () => {} }) {
  let lastAction = null;

  const toState = (sheet) => (sheet?.ready
    ? { screen: 'ready', sheet, lost: false }
    : { screen: 'setup', lost: Boolean(sheet?.lost) });

  // "gate" é a autorização já disparada pelo clique; as repetições não a reutilizam.
  async function run(message, action, gate) {
    lastAction = () => run(message, action);
    store.set({ screen: 'busy', message, error: null });
    try {
      await gate;
      store.set(toState(await action()));
    } catch (error) {
      const reauth = error instanceof ReauthRequiredError;
      store.set({ screen: reauth ? 'reconnect' : 'error', error: error.message });
      return;
    }
    const { screen, sheet } = store.get();
    if (screen === 'ready') await onReady(sheet);
  }

  const locate = (gate) => run('Procurando sua planilha…', () => drive.locate(), gate);

  // auth.signIn e auth.ensureFresh são chamados antes de qualquer espera, para o popup abrir.
  async function authorize(next, failureScreen) {
    const signingIn = auth.signIn();
    store.set({ screen: 'busy', message: 'Conectando à sua conta Google…', error: null, notice: null });
    try {
      await signingIn;
    } catch (error) {
      store.set({ screen: failureScreen, error: error.message });
      return;
    }
    await next();
  }

  // Volta à entrada e descarta o que estava na memória. forget: apaga também o atalho deste navegador.
  function leave(message, { forget = false } = {}) {
    auth.signOut();
    if (forget) drive.forgetShortcut();
    lastAction = null;
    onSignedOut();
    store.set({
      screen: 'login', notice: message, error: null, sheet: null, lost: false,
      others: null, othersError: null, othersStatus: 'idle', accountBusy: false, accountError: null,
    });
  }

  // Lista de outras planilhas na aba Ajustes: não troca a tela, só atualiza "others".
  async function manageSheets(gate, work) {
    store.set({ othersStatus: 'loading', othersError: null });
    try {
      await gate;
      if (work) await work();
      const [active, archived] = await Promise.all([drive.listActive(), drive.listArchived()]);
      store.set({ others: { active, archived }, othersStatus: 'idle' });
    } catch (error) {
      store.set({ othersStatus: 'idle', othersError: error.message });
    }
  }

  return {
    signIn: () => authorize(() => locate(), 'login'),
    signOut(options) {
      leave('Você saiu. Suas horas continuam na planilha do seu Google Drive.', options);
    },
    async removeAccess() {
      const gate = auth.ensureFresh();
      store.set({ accountBusy: true, accountError: null });
      try {
        await gate;
        await auth.revoke();
      } catch (error) {
        store.set({ accountBusy: false, accountError: error.message });
        return;
      }
      leave('Acesso removido. A planilha continua no seu Google Drive.');
    },
    clearAccountError() {
      store.set({ accountError: null });
    },
    reconnect() {
      const retry = lastAction;
      return authorize(() => (retry ? retry() : locate()), 'reconnect');
    },
    createSpreadsheet(presetId) {
      const gate = auth.ensureFresh();
      return run('Criando sua planilha no Google Drive…', () => drive.create(presetId), gate);
    },
    listSheets() {
      return manageSheets(auth.ensureFresh());
    },
    archiveSheet(id) {
      return manageSheets(auth.ensureFresh(), () => drive.archive(id));
    },
    // Desfaz o arquivamento e passa a usar a planilha.
    restoreSheet(id) {
      const gate = auth.ensureFresh();
      return run('Restaurando a planilha…', async () => {
        await drive.restore(id);
        await drive.use(id);
        return drive.locate();
      }, gate);
    },
    useSheet(id) {
      const gate = auth.ensureFresh();
      return run('Trocando de planilha…', async () => {
        await drive.use(id);
        return drive.locate();
      }, gate);
    },
    // Procura de novo (por exemplo, depois de restaurar a planilha da lixeira do Drive).
    findAgain() {
      return locate(auth.ensureFresh());
    },
    // Tira a planilha atual de uso (arquivando; nunca apaga) e cria outra com o perfil escolhido.
    restart(presetId, { trash = false } = {}) {
      const { id } = store.get().sheet;
      const gate = auth.ensureFresh();
      return run('Arquivando a planilha atual e criando outra…', async () => {
        await drive.archive(id, { trash });
        // Sempre uma planilha nova: sem isso, outra planilha ativa seria reaberta e o modelo escolhido, ignorado.
        return drive.create(presetId, { forceNew: true });
      }, gate);
    },
    // Recria só as abas e cabeçalhos que faltam, sem limpar dados.
    repair(presetId) {
      const { id } = store.get().sheet;
      const gate = auth.ensureFresh();
      return run('Reparando a planilha…', async () => {
        await drive.repair(id, presetId);
        return drive.locate();
      }, gate);
    },
    retry() {
      if (!auth.hasToken()) return this.reconnect();
      return lastAction ? lastAction() : locate();
    },
  };
}
