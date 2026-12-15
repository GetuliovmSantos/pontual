// Estrutura da planilha (schemaVersion 3). Mudou aqui: suba SCHEMA_VERSION e confira a migração (drive.js).
// "since" é a versão em que a aba passou a existir (sem ele, desde a 1).
import { SHEET_NAMES } from './config.js';

const date = { type: 'DATE', pattern: 'dd/mm/yyyy' };
const time = { type: 'TIME', pattern: 'hh:mm' };

export const SHEETS = Object.freeze([
  {
    key: 'records',
    title: SHEET_NAMES.records,
    // "Tipo" é gravado no registro para que mudar o catálogo não altere o passado.
    headers: ['ID', 'Data', 'Turno', 'Atividade', 'Tipo', 'Entrada', 'Saída', 'Observação', 'Atualizado em'],
    formats: { 1: date, 5: time, 6: time },
  },
  { key: 'activities', title: SHEET_NAMES.activities, headers: ['Nome', 'Tipo', 'Ativa'], formats: {} },
  { key: 'params', title: SHEET_NAMES.params, headers: ['Vigência', 'Parâmetro', 'Valor'], formats: { 0: date } },
  {
    key: 'conversion',
    title: SHEET_NAMES.conversion,
    headers: ['Vigência', 'Minutos reais', 'Minutos pagos'],
    formats: { 0: date },
  },
  // Dados do cabeçalho e opções dos relatórios, um por linha.
  { key: 'report', title: SHEET_NAMES.report, headers: ['Chave', 'Valor'], formats: {}, since: 2 },
  // Horários da folha de frequência: a chave é um dia (ajuste só dele) ou os horários lançados (modelo).
  { key: 'timesheet', title: SHEET_NAMES.timesheet, headers: ['Chave', 'Entrada 1', 'Saída 1', 'Entrada 2', 'Saída 2'], formats: {}, since: 2 },
  { key: 'classes', title: SHEET_NAMES.classes, headers: ['Turma', 'Curso', 'Unidade curricular', 'ID da turma'], formats: {}, since: 2 },
]);
