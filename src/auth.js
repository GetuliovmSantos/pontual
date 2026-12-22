// Google Identity Services (token client): login, token somente em memória, renovação e saída.
import { asNetworkError } from './http.js';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const EXPIRY_MARGIN_MS = 5 * 60 * 1000;
// Sem limite, um pedido pendurado deixa o app em "Salvando…" até o navegador desistir, o que leva minutos.
const REQUEST_TIMEOUT_MS = 30 * 1000;
// A função de revogar do Google Identity Services responde "sucesso" até sem rede; por isso o pedido é feito aqui.
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

export class ReauthRequiredError extends Error {
  constructor(reason) {
    super('É preciso reconectar à conta Google. Se uma janela foi bloqueada, permita popups.');
    this.name = 'ReauthRequiredError';
    this.reason = reason;
  }
}

export class ScopeDeniedError extends Error {
  constructor() {
    super('A permissão para criar a planilha no seu Drive não foi concedida.');
    this.name = 'ScopeDeniedError';
  }
}

export function loadGis(doc = document) {
  return new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = GIS_SRC;
    script.onload = () => resolve(globalThis.google.accounts.oauth2);
    script.onerror = () => {
      script.remove();
      reject(new Error('Não foi possível carregar o login do Google. Verifique a conexão.'));
    };
    doc.head.append(script);
  });
}

export function createAuth({
  oauth2, clientId, scope, fetchFn = (...a) => fetch(...a), now = Date.now,
  // Um sinal novo por envio: o tempo da pessoa na janela do Google, entre um envio e outro, não conta.
  timeout = () => AbortSignal.timeout?.(REQUEST_TIMEOUT_MS),
}) {
  let token = null;
  let expiresAt = 0;
  let pending = null;
  let settle = null;

  const finish = (error) => {
    const current = settle;
    settle = null;
    pending = null;
    if (!current) return;
    if (error) current.reject(error);
    else current.resolve();
  };

  const client = oauth2.initTokenClient({
    client_id: clientId,
    scope,
    callback: (response) => {
      if (response.error) return finish(new ReauthRequiredError(response.error));
      if (!String(response.scope).split(' ').includes(scope)) return finish(new ScopeDeniedError());
      token = response.access_token;
      expiresAt = now() + Number(response.expires_in) * 1000;
      return finish();
    },
    error_callback: (error) => finish(new ReauthRequiredError(error.type)),
  });

  // O popup só abre se esta chamada vier de um clique: não coloque "await" antes dela.
  function requestToken(overrides) {
    if (pending) return pending;
    const result = new Promise((resolve, reject) => {
      settle = { resolve, reject };
    });
    pending = result;
    client.requestAccessToken(overrides);
    return result;
  }

  const isFresh = () => token !== null && now() < expiresAt - EXPIRY_MARGIN_MS;

  async function authorizedFetch(url, options = {}) {
    if (token === null) throw new ReauthRequiredError('no_token');
    let used = null;
    const send = () => {
      used = token;
      return fetchFn(url, { ...options, signal: timeout(), headers: { ...options.headers, Authorization: `Bearer ${used}` } });
    };
    let response = await send();
    if (response.status !== 401) return response;
    // Se outro pedido já renovou enquanto este esperava, só repete: não descarta o token novo nem abre outro popup.
    if (token === used) token = null;
    if (token === null) await requestToken({ prompt: '' });
    response = await send();
    if (response.status === 401) {
      token = null;
      throw new ReauthRequiredError('unauthorized');
    }
    return response;
  }

  function signOut() {
    token = null;
    expiresAt = 0;
  }

  // Retira a permissão do Pontual na conta Google. Só sai se o Google confirmar.
  async function revoke() {
    if (token === null) throw new ReauthRequiredError('no_token');
    let response;
    try {
      response = await fetchFn(REVOKE_URL, { method: 'POST', body: new URLSearchParams({ token }), signal: timeout() });
    } catch (error) {
      throw asNetworkError(error);
    }
    // Token recusado: descarta, para a próxima tentativa pedir um novo.
    signOut();
    if (!response.ok) {
      throw new Error('O Google não confirmou a remoção do acesso. Tente de novo ou remova na página de permissões da sua conta.');
    }
  }

  return {
    signOut,
    revoke,
    signIn: () => requestToken(),
    // Chame no início de um clique (ex.: "Salvar") para renovar antes de expirar.
    ensureFresh: () => (isFresh() ? Promise.resolve() : requestToken({ prompt: '' })),
    hasToken: () => token !== null,
    // Sem abrir popup: o token ainda vale? (Quem relê sozinho, sem clique, só age se valer.)
    isFresh,
    fetch: authorizedFetch,
  };
}
