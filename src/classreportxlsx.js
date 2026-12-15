// Relatório de horas em sala em .xlsx, no desenho da tela e do PDF.
import { formatDate } from './validate.js';
import { STYLES, S } from './timesheetxlsx.js';
import { cell, workbook } from './xlsx.js';

const round2 = (minutes) => Math.round((minutes / 60) * 100) / 100;

// result: saída de buildClassReport; instructor: nome do instrutor; whole: o período é um mês inteiro.
export function classReportXlsx({ result, instructor, whole, monthName, now = new Date() }) {
  const first = 5;
  const last = first + result.rows.length - 1;
  const totalRow = last + 1;
  const rows = [];
  const row = (number, cells, height) => rows.push(`<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`);
  const merged = (number, text, style, height) => row(number, [cell(`A${number}`, style, text), cell(`B${number}`, style, ''), cell(`C${number}`, style, '')], height);

  merged(1, whole ? 'RELATÓRIO DE HORAS MENSAL' : 'RELATÓRIO DE HORAS', S.title, 30);
  merged(2, `Instrutor: ${instructor}`, S.block, 21);
  merged(3, whole ? `Mês/Ano de Referência: ${monthName.replace(' de ', '/')}` : `Período: ${formatDate(result.from)} a ${formatDate(result.to)}`, S.block, 21);
  row(4, ['Curso', 'Unidade curricular', 'Carga horária'].map((name, i) => cell(`${'ABC'[i]}4`, S.head, name)), 24);
  result.rows.forEach((item, index) => {
    const r = first + index;
    row(r, [cell(`A${r}`, S.text, item.course), cell(`B${r}`, S.text, item.unit), cell(`C${r}`, S.hours, round2(item.minutes))]);
  });
  row(totalRow, [
    cell(`A${totalRow}`, S.totalLabel, ''), cell(`B${totalRow}`, S.totalLabel, 'TOTAL DE HORAS:'),
    cell(`C${totalRow}`, S.totalHours, result.rows.length > 0 ? { formula: `SUM(C${first}:C${last})`, value: round2(result.totalMinutes) } : 0),
  ]);

  const merges = ['A1:C1', 'A2:C2', 'A3:C3'];
  const xml = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + '<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>'
    + '<cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="38" customWidth="1"/><col min="3" max="3" width="16" customWidth="1"/></cols>'
    + `<sheetData>${rows.join('')}</sheetData>`
    + `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>';
  return workbook({ sheet: { name: 'Horas em sala', xml, logo: null }, styles: STYLES, now });
}
