// Configuração pública do app. O CLIENT_ID do OAuth não é segredo.
export const APP_NAME = 'Pontual';
export const APP_ID = 'pontual';
// Marca das planilhas que o usuário tirou de uso: o app não as procura mais.
export const ARCHIVED_APP_ID = 'pontual-arquivada';
// Toda mudança no app sobe a versão (o CI confere). Entre releases usamos X.Y.Z-beta.N; na release, sai o sufixo.
export const APP_VERSION = '0.2.0-beta.10';
// Data da última mudança, mostrada no rodapé junto com a versão (aaaa-mm-dd).
export const APP_UPDATED = '2026-12-07';
export const SCHEMA_VERSION = 2;

export const CLIENT_ID = '854316851759-7psh252kgamp9k4rjfun18bt7pg3d9vc.apps.googleusercontent.com';
export const OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export const SPREADSHEET_TITLE = 'Pontual — Registro de Horas';
export const TIME_ZONE = 'America/Sao_Paulo';
export const SHEET_LOCALE = 'pt_BR';

export const SHEET_NAMES = Object.freeze({
  records: 'Lançamentos',
  activities: 'Atividades',
  params: 'Parâmetros',
  conversion: 'Conversão de aula',
  report: 'Relatórios',
  timesheet: 'Folha',
  classes: 'Turmas',
});

export const STORAGE_KEY_SPREADSHEET = 'pontual.spreadsheetId';
