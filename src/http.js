// Requisições JSON para as APIs do Google.

export class ApiError extends Error {
  constructor(status, detail) {
    super(`O Google respondeu com erro ${status}${detail ? `: ${detail}` : ''}`);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function createRequest(fetchFn) {
  return async function request(url, { method = 'GET', body } = {}) {
    const response = await fetchFn(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, data?.error?.message);
    }
    return response.json();
  };
}
