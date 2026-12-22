// Relatório de horas em sala em .xlsx, no desenho da tela e do PDF.
import { formatDate } from './validate.js';
import { STYLES, S } from './timesheetxlsx.js';
import { cell, workbook } from './xlsx.js';

// A célula guarda o tempo exato e o formato mostra duas casas: arredondar linha a linha faria a soma divergir da tela.
const hours = (minutes) => minutes / 60;

// result: saída de buildClassReport; instructor: nome do instrutor; whole: o período é um mês inteiro.
export function classReportXlsx({ result, instructor, whole, monthName, now = new Date() }) {
  const first = 5;
  const last = first + result.rows.length - 1;
  // Linhas em branco até completar o quadro, como no modelo em papel.
  const filled = Math.max(12, result.rows.length);
  const totalRow = first + filled;
  const rows = [];
  const row = (number, cells, height) => rows.push(`<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`);
  const who = (number, label, value) => row(number, [cell(`A${number}`, S.classLabel, `${label}:`), cell(`B${number}`, S.classValue, value), cell(`C${number}`, S.classValue, '')], 22);

  row(1, [cell('A1', S.classTitle, whole ? 'RELATÓRIO DE HORAS MENSAL' : 'RELATÓRIO DE HORAS'), cell('B1', S.classTitle, ''), cell('C1', S.classTitle, '')], 30);
  who(2, 'INSTRUTOR', instructor);
  who(3, whole ? 'MÊS/ANO DE REFERÊNCIA' : 'PERÍODO', whole ? monthName.replace(' de ', '/') : `${formatDate(result.from)} a ${formatDate(result.to)}`);
  row(4, ['CURSO', 'UNIDADE CURRICULAR', 'CARGA HORÁRIA'].map((name, i) => cell(`${'ABC'[i]}4`, i < 2 ? S.classHead : S.classValue, name)), 24);
  for (let index = 0; index < filled; index += 1) {
    const r = first + index;
    const item = result.rows[index];
    row(r, [cell(`A${r}`, S.classText, item?.course ?? ''), cell(`B${r}`, S.classText, item?.unit ?? ''), cell(`C${r}`, S.classHours, item ? hours(item.minutes) : '')]);
  }
  row(totalRow, [
    cell(`A${totalRow}`, 0, ''), cell(`B${totalRow}`, S.classTotalLabel, 'TOTAL DE HORAS:'),
    cell(`C${totalRow}`, S.classTotal, result.rows.length > 0 ? { formula: `SUM(C${first}:C${last})`, value: hours(result.totalMinutes) } : 0),
  ]);

  const merges = ['A1:C1', 'B2:C2', 'B3:C3'];
  const xml = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + '<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>'
    + '<cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="38" customWidth="1"/><col min="3" max="3" width="16" customWidth="1"/></cols>'
    + `<sheetData>${rows.join('')}</sheetData>`
    + `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>';
  return workbook({ sheet: { name: 'Horas em sala', xml, logo: null }, styles: STYLES, now });
}
