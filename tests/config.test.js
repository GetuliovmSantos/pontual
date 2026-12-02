import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION, OAUTH_SCOPE, SCHEMA_VERSION } from '../src/config.js';

test('APP_VERSION segue o versionamento semântico', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
});

test('o escopo OAuth é apenas drive.file', () => {
  assert.equal(OAUTH_SCOPE, 'https://www.googleapis.com/auth/drive.file');
});

test('schemaVersion é um inteiro positivo', () => {
  assert.ok(Number.isInteger(SCHEMA_VERSION) && SCHEMA_VERSION > 0);
});
