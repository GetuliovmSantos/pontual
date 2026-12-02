// Montagem do app.
import { APP_VERSION, CLIENT_ID, OAUTH_SCOPE, TIME_ZONE } from '../config.js';
import { createAuth, loadGis } from '../auth.js';
import { createRequest } from '../http.js';
import { createDrive } from '../drive.js';
import { createStore } from '../state.js';
import { createApp } from '../app.js';
import { createSheets } from '../sheets.js';
import { createRecords } from '../records.js';
import { render } from './screens.js';

document.getElementById('app-version').textContent = `v${APP_VERSION}`;

const root = document.getElementById('app');
const store = createStore({ screen: 'busy', message: 'Carregando…', error: null });
const recordsStore = createStore({ loaded: false, failure: null });
let app = null;
const records = { controller: null, get state() { return recordsStore.get(); } };
const draw = () => render(root, store.get(), app, records);
store.subscribe(draw);
recordsStore.subscribe(() => { if (store.get().screen === 'ready') draw(); });
draw();

// Hoje no fuso do app, no formato aaaa-mm-dd.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());

// Acessar window.localStorage pode lançar erro com cookies bloqueados.
function shortcutStorage() {
  try { return window.localStorage; } catch { return null; }
}

async function start() {
  if (!CLIENT_ID) {
    store.set({ screen: 'unavailable', error: 'Falta configurar o CLIENT_ID em src/config.js (veja o README).' });
    return;
  }
  try {
    const auth = createAuth({ oauth2: await loadGis(), clientId: CLIENT_ID, scope: OAUTH_SCOPE });
    const request = createRequest(auth.fetch);
    const drive = createDrive({ request, storage: shortcutStorage() });
    records.controller = createRecords({
      auth, sheets: createSheets({ request }), store: recordsStore, today, newId: () => crypto.randomUUID(),
    });
    app = createApp({ auth, drive, store, onReady: (sheet) => records.controller.open(sheet.id) });
    store.set({ screen: 'login' });
  } catch (error) {
    store.set({ screen: 'unavailable', error: error.message });
  }
}

start();
