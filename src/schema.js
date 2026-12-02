// Estrutura da planilha (schemaVersion 1). Mudou aqui: suba SCHEMA_VERSION e escreva a migração.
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
]);
