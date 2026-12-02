// Fluxo de acesso: entrar, localizar ou criar a planilha. Sem DOM e sem fetch direto.
import { ReauthRequiredError } from './auth.js';

export function createApp({ auth, drive, store, onReady = () => {} }) {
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
    store.set({ screen: 'busy', message: 'Conectando à sua conta Google…', error: null });
    try {
      await signingIn;
    } catch (error) {
      store.set({ screen: failureScreen, error: error.message });
      return;
    }
    await next();
  }

  return {
    signIn: () => authorize(() => locate(), 'login'),
    reconnect() {
      const retry = lastAction;
      return authorize(() => (retry ? retry() : locate()), 'reconnect');
    },
    createSpreadsheet(presetId) {
      const gate = auth.ensureFresh();
      return run('Criando sua planilha no Google Drive…', () => drive.create(presetId), gate);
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
        return drive.create(presetId);
      }, gate);
    },
    // Recria só as abas e cabeçalhos que faltam, sem limpar dados.
    repair() {
      const { id } = store.get().sheet;
      const gate = auth.ensureFresh();
      return run('Reparando a planilha…', async () => {
        await drive.repair(id);
        return drive.locate();
      }, gate);
    },
    retry() {
      if (!auth.hasToken()) return this.reconnect();
      return lastAction ? lastAction() : locate();
    },
  };
}
