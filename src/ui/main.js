// Montagem do app.
import { APP_UPDATED, APP_VERSION, CLIENT_ID, OAUTH_SCOPE, TIME_ZONE } from '../config.js';
import { formatDate } from '../validate.js';
import { createAuth, loadGis } from '../auth.js';
import { createRequest } from '../http.js';
import { createDrive } from '../drive.js';
import { createStore } from '../state.js';
import { createApp } from '../app.js';
import { createSheets } from '../sheets.js';
import { createRecords } from '../records.js';
import { createSettings } from '../settingsctl.js';
import { createPeriods } from '../periodctl.js';
import { createUpdateWatch, ownFiles, refreshFiles } from '../update.js';
import { announcer } from './announce.js';
import { hrefFor, parseRoute } from './route.js';
import { render } from './screens.js';
import { requestFocus } from './tabs.js';
import { createLogo } from './logo.js';
import { createTheme } from './theme.js';
import { createUpdateBanner } from './update-banner.js';

document.getElementById('app-version').textContent = `v${APP_VERSION} · atualizado em ${formatDate(APP_UPDATED)}`;

// Acessar window.localStorage pode lançar erro com cookies bloqueados.
function shortcutStorage() {
  try { return window.localStorage; } catch { return null; }
}

const root = document.getElementById('app');
const store = createStore({ screen: 'busy', message: 'Carregando…', error: null });
const recordsStore = createStore({ loaded: false, failure: null });
const settingsStore = createStore({ status: 'idle', errors: [], message: '', failure: null });
const periodStore = createStore({ status: 'idle', preview: null, errors: [], message: '', failure: null, confirmingBatch: null });
const uiStore = createStore({
  restartOpen: false, restartPreset: 'generic', restartTrash: false, restartAck: false, conversionDraft: null, conversionDate: null,
  periodDraft: null, monthDay: null, listDay: null, gridDay: null, rangeFrom: null, rangeTo: null, rangeFilter: '', summaryOpen: false, advancedOpen: false, openParams: {}, openReport: {}, reportDraft: null, classDraft: null, classAsk: null, classRemove: null, activityOff: null, reportKind: 'folha', sheetFrom: null, sheetTo: null, sheetEdit: null, shiftDraft: null, logoError: null, signOutForget: false, revokeOpen: false, revokeAck: false,
});
// Cópia do estado inicial da tela, para zerar ao sair.
const freshUi = { ...uiStore.get() };
const wide = () => window.matchMedia('(min-width: 900px)').matches;
// Abrir ou recarregar começa sempre no Mês, como no primeiro acesso.
window.history.replaceState(null, '', hrefFor('mes'));
const routeStore = createStore(parseRoute(window.location.hash));

// Hoje no fuso do app, no formato aaaa-mm-dd.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());

const records = { controller: null, get state() { return recordsStore.get(); } };
const settings = { controller: null, get state() { return settingsStore.get(); } };
const periods = { controller: null, get state() { return periodStore.get(); } };
const ctx = {
  get state() { return store.get(); },
  get route() { return routeStore.get(); },
  app: null,
  records,
  settings,
  periods,
  // quiet: guarda o que a pessoa digita sem redesenhar a tela.
  ui: { get state() { return uiStore.get(); }, set: (patch) => uiStore.set(patch), quiet: (patch) => Object.assign(uiStore.get(), patch) },
  theme: createTheme({
    storage: shortcutStorage() ?? { getItem: () => null, setItem() {}, removeItem() {} },
    root: document.documentElement,
  }),
  today,
  print: () => window.print(),
  // Entrega um arquivo gerado no aparelho como download.
  download(name, bytes, type) {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  },
  logo: createLogo({ storage: shortcutStorage() ?? { getItem: () => null, setItem() { throw new Error('sem armazenamento'); }, removeItem() {} } }),
  reload: () => window.location.reload(),
  navigate: (tab, sub, { replace = false } = {}) => {
    if (replace) window.location.replace(hrefFor(tab, sub));
    else window.location.hash = hrefFor(tab, sub);
  },
  wide,
  // Do Mês: abre o turno na aba Um dia, já em edição.
  editRecord(id, date) {
    records.controller.setDate(date);
    records.controller.edit(id);
    requestFocus('f-date');
    ctx.navigate('hoje', 'turno');
  },
  openDay(date) {
    records.controller.setDate(date);
    requestFocus('f-date');
    ctx.navigate('hoje');
  },
};

const draw = () => render(root, ctx);
store.subscribe(draw);
uiStore.subscribe(draw);
routeStore.subscribe(draw);
// Trocar de aba começa a nova tela no topo, não na altura em que a anterior estava rolada.
routeStore.subscribe(() => window.scrollTo(0, 0));
recordsStore.subscribe(() => { if (store.get().screen === 'ready') draw(); });
settingsStore.subscribe(() => { if (store.get().screen === 'ready') draw(); });
periodStore.subscribe(() => { if (store.get().screen === 'ready') draw(); });
// Fechar ou recarregar com um turno digitado e não salvo: o navegador pergunta antes.
window.addEventListener('beforeunload', (event) => {
  if (!records.controller?.hasUnsaved()) return;
  event.preventDefault();
  event.returnValue = '';
});
window.addEventListener('hashchange', () => {
  Object.assign(settingsStore.get(), { message: '', errors: [] });
  Object.assign(periodStore.get(), { message: '' });
  Object.assign(recordsStore.get(), { message: '', undo: null });
  // Sem "undo", o "Tentar de novo" do Desfazer não faria nada.
  if (recordsStore.get().failure?.action === 'undoRemove') recordsStore.get().failure = null;
  uiStore.get().shiftDraft = null;
  routeStore.set(parseRoute(window.location.hash));
});
// O endereço é usado pelas rotas, então "Pular para o conteúdo" só move o foco.
document.getElementById('skip').addEventListener('click', (event) => {
  event.preventDefault();
  const target = root.querySelector('[role="tabpanel"]') ?? root;
  target.focus();
  target.scrollIntoView();
});
draw();

// Versão nova: pergunta ao abrir, ao voltar para a aba e de meia em meia hora.
const isWriting = () => store.get().screen === 'busy' || store.get().accountBusy === true || store.get().othersStatus === 'loading'
  || ['saving', 'removing'].includes(recordsStore.get().status) || settingsStore.get().status === 'saving'
  || periodStore.get().status === 'working';
const appFetch = (...args) => fetch(...args);
const banner = createUpdateBanner({
  container: document.getElementById('update'),
  isBusy: isWriting,
  say: (text) => announcer.say(text),
  async apply() {
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    await refreshFiles(ownFiles(loaded, new URL('.', window.location.href).href), appFetch);
    window.location.reload();
  },
});
[store, recordsStore, settingsStore, periodStore].forEach((each) => each.subscribe(() => banner.refresh()));
const updates = createUpdateWatch({ fetchFn: appFetch, running: APP_VERSION, onUpdate: () => banner.show() });
// O dia pode virar com o app aberto: confere ao voltar para a aba e a cada minuto.
function checkDay() {
  const previous = records.controller?.refreshDay();
  const period = uiStore.get().periodDraft;
  // O formulário de vários dias, se ninguém mexeu nele, recomeça no novo dia.
  if (previous && period && period.from === previous && period.to === previous && !period.label
    && period.slots.every((slot) => !slot.start && !slot.end)) uiStore.set({ periodDraft: null });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  checkDay();
  updates.check();
  // Com um campo em foco (formulário de Ajustes, por exemplo) não redesenha a tela por baixo da pessoa.
  if (!document.activeElement?.matches('input, textarea, select')) records.controller?.refreshData();
});
setInterval(checkDay, 60 * 1000);
setInterval(() => updates.check(), 30 * 60 * 1000);
updates.check();

async function start() {
  if (!CLIENT_ID) {
    store.set({ screen: 'unavailable', error: 'Falta configurar o CLIENT_ID em src/config.js (veja o README).' });
    return;
  }
  try {
    const auth = createAuth({ oauth2: await loadGis(), clientId: CLIENT_ID, scope: OAUTH_SCOPE });
    const request = createRequest(auth.fetch);
    const drive = createDrive({ request, storage: shortcutStorage() ?? { getItem: () => null, setItem() {}, removeItem() {} } });
    records.controller = createRecords({
      auth, sheets: createSheets({ request }), store: recordsStore, today, newId: () => crypto.randomUUID(),
    });
    settings.controller = createSettings({
      auth, sheets: createSheets({ request }), store: settingsStore, records: records.controller, sheetId: () => store.get().sheet?.id,
    });
    periods.controller = createPeriods({
      auth, sheets: createSheets({ request }), store: periodStore, data: () => recordsStore.get(),
      reload: () => records.controller.load(), sheetId: () => store.get().sheet?.id, newId: () => crypto.randomUUID(),
      // Depois de lançar, o formulário volta ao começo (atividade, datas, dias, horários e turma).
      onLaunched: () => uiStore.set({ periodDraft: null }),
      addClass: (cls) => records.controller.addClass(cls),
    });
    ctx.returning = () => drive.hasShortcut();
    ctx.app = createApp({
      auth, drive, store,
      // Ao sair: nada da conta anterior fica na memória, e a próxima entrada começa no Mês.
      onSignedOut: () => {
        records.controller.close();
        settings.controller.open();
        periods.controller.open();
        uiStore.set({ ...freshUi });
        window.history.replaceState(null, '', hrefFor('mes'));
        routeStore.set(parseRoute(window.location.hash));
        requestFocus('btn-login');
      },
      // A cada planilha aberta, descarta rascunhos e a lista de outras planilhas da anterior.
      onReady: (sheet) => {
        uiStore.set({ conversionDraft: null, periodDraft: null });
        store.set({ others: null, othersError: null });
        settings.controller.open();
        periods.controller.open();
        return records.controller.open(sheet.id);
      },
    });
    store.set({ screen: 'login' });
  } catch (error) {
    store.set({ screen: 'unavailable', error: error.message, canReload: true });
  }
}

start();
