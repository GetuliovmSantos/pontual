// Folha de frequência em .xlsx, no mesmo desenho da folha da tela e do PDF.
import { formatDate } from './validate.js';
import {
  cell, columnName, dataUrlToBytes, imageSize, workbook,
} from './xlsx.js';

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

// Índices de estilo (ver STYLES): quem monta as linhas só escolhe o nome.
const S = {
  title: 1, text: 2, time: 3, hours: 4, weekText: 5, weekTime: 6, weekHours: 7, head: 8, block: 9, monthTotal: 10, sign: 11,
  totalLabel: 12, totalHours: 13,
};

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3">
<numFmt numFmtId="164" formatCode="0.00;-0.00;;@"/>
<numFmt numFmtId="165" formatCode="&quot;Horas no mês: &quot;0.00"/>
<numFmt numFmtId="166" formatCode="hh:mm"/>
</numFmts>
<fonts count="3">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="14"/><name val="Calibri"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE6E6E6"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="3">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>
<border><left/><right/><top style="thin"><color auto="1"/></top><bottom/><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="165" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="2" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
</cellXfs>
</styleSheet>`;

const COLUMNS = ['Dia', 'Entrada 01', 'Saída 01', 'Entrada 02', 'Saída 02', 'Horas trabalhadas', 'Hora extra'];
const round2 = (minutes) => Math.round((minutes / 60) * 100) / 100;

// O logo cabe na célula do topo: cabe em 220 x 70 pixels, sem ampliar.
function fitLogo(dataUrl) {
  const image = dataUrlToBytes(dataUrl);
  const size = image && imageSize(image);
  if (!image || !size || size.width === 0 || size.height === 0) return null;
  const scale = Math.min(1, 220 / size.width, 70 / size.height);
  return { ...image, width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

// result: saída de buildTimesheet; monthName: "Dezembro de 2026"; logoDataUrl: data URL PNG/JPEG ou null.
export function timesheetXlsx({ result, monthName, logoDataUrl = null, now = new Date() }) {
  const { config, days } = result;
  const logo = logoDataUrl ? fitLogo(logoDataUrl) : null;
  const first = 4;
  const last = first + days.length - 1;
  const totalRow = last + 1;
  const signRow = totalRow + 3;
  const extraRule = (row) => ({
    formula: `IF(F${row}>=${config.extraAPartirDe},F${row}-${config.jornada},0)`,
  });

  const header = [
    config.empresa && `Empresa: ${config.empresa}`,
    config.cnpj && `CNPJ: ${config.cnpj}`,
    `Mês/Ano de Referência: ${monthName.replace(' de ', '/')}`,
    config.nome && `Nome Funcionário: ${config.nome}`,
    config.matricula && `Matrícula: ${config.matricula}`,
  ].filter(Boolean);

  const rows = [];
  const row = (number, cells, height) => rows.push(`<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`);

  row(1, [cell('A1', 0, ''), cell('B1', S.title, 'REGISTRO DE FREQ. MANUAL'), ...[2, 3, 4, 5, 6].map((i) => cell(`${columnName(i)}1`, S.title, ''))],
    logo ? Math.max(30, Math.round(logo.height * 0.75) + 8) : 30);
  row(2, [
    cell('A2', S.block, header.join('\n')),
    ...[1, 2, 3, 4, 5].map((i) => cell(`${columnName(i)}2`, S.block, '')),
    cell('G2', S.monthTotal, { formula: `SUM(F${first}:F${last})`, value: round2(result.totalMinutes) }),
  ], 15 * header.length + 6);
  row(3, COLUMNS.map((name, i) => cell(`${columnName(i)}3`, S.head, name)), 32);

  days.forEach((day, index) => {
    const r = first + index;
    const weekend = day.weekday === 0 || day.weekday === 6;
    const [one, two] = day.slots;
    const time = (slot, edge) => (slot && slot[edge] !== null ? slot[edge] / 1440 : '');
    row(r, [
      cell(`A${r}`, weekend ? S.weekText : S.text, `${WEEKDAYS[day.weekday]}, ${formatDate(day.date)}`),
      cell(`B${r}`, weekend ? S.weekTime : S.time, time(one, 'start')),
      cell(`C${r}`, weekend ? S.weekTime : S.time, time(one, 'end')),
      cell(`D${r}`, weekend ? S.weekTime : S.time, time(two, 'start')),
      cell(`E${r}`, weekend ? S.weekTime : S.time, time(two, 'end')),
      // ROUND: a soma das frações de dia pode dar 8,9999999 e a hora extra deixaria de contar.
      cell(`F${r}`, weekend ? S.weekHours : S.hours, { formula: `ROUND(((C${r}-B${r})+(E${r}-D${r}))*24,2)`, value: round2(day.minutes) }),
      cell(`G${r}`, weekend ? S.weekHours : S.hours, { ...extraRule(r), value: round2(day.extraMinutes) }),
    ]);
  });

  row(totalRow, [
    cell(`A${totalRow}`, S.totalLabel, 'Total do mês'),
    ...[1, 2, 3, 4].map((i) => cell(`${columnName(i)}${totalRow}`, S.totalLabel, '')),
    cell(`F${totalRow}`, S.totalHours, { formula: `SUM(F${first}:F${last})`, value: round2(result.totalMinutes) }),
    cell(`G${totalRow}`, S.totalHours, { formula: `SUM(G${first}:G${last})`, value: round2(result.extraMinutes) }),
  ]);
  row(signRow, [
    cell(`A${signRow}`, S.sign, 'Assinatura Gestor Imediato'), cell(`B${signRow}`, S.sign, ''),
    cell(`F${signRow}`, S.sign, config.nome || 'Assinatura do funcionário'), cell(`G${signRow}`, S.sign, ''),
  ]);

  const merges = ['B1:G1', 'A2:F2', `A${totalRow}:E${totalRow}`, `A${signRow}:B${signRow}`, `F${signRow}:G${signRow}`];
  const xml = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + '<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>'
    + '<cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="5" width="11" customWidth="1"/>'
    + '<col min="6" max="6" width="14" customWidth="1"/><col min="7" max="7" width="22" customWidth="1"/></cols>'
    + `<sheetData>${rows.join('')}</sheetData>`
    + `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>'
    + (logo ? '<drawing r:id="rId1"/>' : '');

  const name = monthName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
  return workbook({ sheet: { name, xml, logo }, styles: STYLES, now });
}

// Nome do arquivo: folha-frequencia-2026-12.xlsx
export const timesheetFileName = (month) => `folha-frequencia-${month}.xlsx`;
