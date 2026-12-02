import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReauthRequiredError } from '../src/auth.js';
import { ApiError, createRequest } from '../src/http.js';

test('devolve o JSON quando a resposta é ok', async () => {
  const request = createRequest(async () => ({ ok: true, json: async () => ({ id: '1' }) }));
  assert.deepEqual(await request('https://exemplo.test'), { id: '1' });
});

test('lança ApiError com status e detalhe do Google quando a resposta falha', async () => {
  const request = createRequest(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ error: { message: 'Permissão negada' } }),
  }));
  await assert.rejects(
    request('https://exemplo.test'),
    (error) => error instanceof ApiError && error.status === 403 && error.message === 'O Google respondeu com erro 403: Permissão negada',
  );
  const noJson = createRequest(async () => ({
    ok: false,
    status: 500,
    json: async () => { throw new Error('inválido'); },
  }));
  await assert.rejects(
    noJson('https://exemplo.test'),
    (error) => error instanceof ApiError && error.status === 500 && error.message === 'O Google respondeu com erro 500',
  );
});

test('traduz TypeError de rede para mensagem em português', async () => {
  const request = createRequest(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(
    request('https://exemplo.test'),
    { message: 'Não foi possível conectar ao Google. Verifique a conexão com a internet.' },
  );
});

test('repassa outros erros sem alterar', async () => {
  const request = createRequest(async () => { throw new ReauthRequiredError('expired'); });
  await assert.rejects(request('https://exemplo.test'), ReauthRequiredError);
});
