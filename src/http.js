// Requisições JSON para as APIs do Google.

export class ApiError extends Error {
  constructor(status, detail) {
    super(`O Google não conseguiu atender ao pedido (erro ${status}).${detail ? ` Detalhe técnico: ${detail}` : ''}`);
    this.name = 'ApiError';
    this.status = status;
  }
}

export class NetworkError extends Error {
  constructor() {
    super('Sem conexão com o Google. Verifique a internet e tente de novo.');
    this.name = 'NetworkError';
  }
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
      // fetch lança TypeError quando não há rede; os demais erros (como pedir reconexão) seguem como estão.
      if (error instanceof TypeError) throw new NetworkError();
      throw error;
    }
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, data?.error?.message);
    }
    return response.json();
  };
}
