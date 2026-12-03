import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP_UPDATED, APP_VERSION, OAUTH_SCOPE, SCHEMA_VERSION } from '../src/config.js';

test('APP_VERSION segue o versionamento semântico (com sufixo -beta.N antes da v0.1.0)', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+(-beta\.\d+)?$/);
});

test('APP_UPDATED é uma data válida e não é futura', () => {
  assert.match(APP_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(Date.parse(`${APP_UPDATED}T00:00:00Z`)));
  assert.ok(APP_UPDATED <= new Date(Date.now() + 86400000).toISOString().slice(0, 10));
});

test('o escopo OAuth é apenas drive.file', () => {
  assert.equal(OAUTH_SCOPE, 'https://www.googleapis.com/auth/drive.file');
});

test('schemaVersion é um inteiro positivo', () => {
  assert.ok(Number.isInteger(SCHEMA_VERSION) && SCHEMA_VERSION > 0);
});
