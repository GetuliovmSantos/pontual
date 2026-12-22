// Requisições JSON para as APIs do Google.

export class ApiError extends Error {
  constructor(status, detail) {
    super(`O Google não conseguiu atender ao pedido (erro ${status}).`);
    this.name = 'ApiError';
    this.detail = detail ?? '';
    this.status = status;
  }
}

export class NetworkError extends Error {
  constructor(message = 'Sem conexão com o Google. Verifique a internet e tente de novo.') {
    super(message);
    this.name = 'NetworkError';
  }
}

// fetch lança TypeError quando não há rede, e TimeoutError (AbortError em navegador mais antigo) quando o limite de
// tempo vence; os demais erros (como pedir reconexão) seguem como estão.
export function asNetworkError(error) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return new NetworkError('O Google demorou demais para responder. Tente de novo em instantes.');
  }
  return error instanceof TypeError ? new NetworkError() : error;
}

export function createRequest(fetchFn) {
  return async function request(url, { method = 'GET', body } = {}) {
    let response;
    try {
      response = await fetchFn(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      throw asNetworkError(error);
    }
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, data?.error?.message);
    }
    // A resposta também pode parar no meio.
    try {
      return await response.json();
    } catch (error) {
      throw asNetworkError(error);
    }
  };
}
