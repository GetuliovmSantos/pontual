// Montagem do app.
import { APP_VERSION, CLIENT_ID, OAUTH_SCOPE } from '../config.js';
import { createAuth, loadGis } from '../auth.js';
import { createRequest } from '../http.js';
import { createDrive } from '../drive.js';
import { createStore } from '../state.js';
import { createApp } from '../app.js';
import { render } from './screens.js';

document.getElementById('app-version').textContent = `v${APP_VERSION}`;

const root = document.getElementById('app');
const store = createStore({ screen: 'busy', message: 'Carregando…', error: null });
let app = null;
store.subscribe((state) => render(root, state, app));
render(root, store.get(), app);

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
    const drive = createDrive({ request: createRequest(auth.fetch), storage: shortcutStorage() });
    app = createApp({ auth, drive, store });
    store.set({ screen: 'login' });
  } catch (error) {
    store.set({ screen: 'unavailable', error: error.message });
  }
}

start();
