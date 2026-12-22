// Folha de frequência em .xlsx, no mesmo desenho da folha da tela e do PDF.
import { longDay } from './timesheet.js';
import { formatDate } from './validate.js';
import {
  cell, columnName, dataUrlToBytes, imageSize, workbook,
} from './xlsx.js';

// Índices de estilo (ver STYLES): quem monta as linhas só escolhe o nome.
export const S = {
  title: 1, text: 2, time: 3, hours: 4, weekText: 5, weekTime: 6, weekHours: 7, head: 8, block: 9, monthTotal: 10, sign: 11,
  totalLabel: 12, totalHours: 13,
  // Só da folha de frequência, nas cores do modelo em papel.
  freqTitle: 14, freqInfo: 15, freqTotal: 16, freqHead: 17, sunText: 18, sunTime: 19, sunHours: 20, hours0: 21, ok: 22, periodTotal: 23,
  // Só do relatório de horas em sala.
  classTitle: 24, classLabel: 25, classValue: 26, classHead: 27, classText: 28, classHours: 29, classTotalLabel: 30, classTotal: 31,
};

export const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4">
<numFmt numFmtId="164" formatCode="0.00;-0.00;;@"/>
<numFmt numFmtId="165" formatCode="&quot;Horas no Mês: &quot;0.00"/>
<numFmt numFmtId="166" formatCode="hh:mm"/>
<numFmt numFmtId="167" formatCode="&quot;Horas no Período: &quot;0.00"/>
</numFmts>
<fonts count="9">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="14"/><name val="Calibri"/></font>
<font><b/><sz val="18"/><color rgb="FF000000"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FF006100"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FF9C0006"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="12"/><color rgb="FFC00000"/><name val="Calibri"/></font>
</fonts>
<fills count="10">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE6E6E6"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF8EA9DB"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF4472C4"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0070C0"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF5B9BD5"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFDEEBF7"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="3">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>
<border><left/><right/><top style="thin"><color auto="1"/></top><bottom/><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="32">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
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
<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="165" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="6" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment/></xf>
<xf numFmtId="166" fontId="6" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="2" fontId="6" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="2" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="2" fontId="5" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="167" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="2" fontId="0" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf numFmtId="2" fontId="8" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
</cellXfs>
</styleSheet>`;

// As células guardam o tempo exato e o formato mostra duas casas: arredondar dia a dia faria a soma divergir da tela.
const decimal = (minutes) => minutes / 60;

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
  const { config, days, period } = result;
  const whole = period.wholeMonth;
  const logo = logoDataUrl ? fitLogo(logoDataUrl) : null;
  const first = 4;
  const last = first + days.length - 1;
  const signRow = last + 3;
  // Colunas: A é o dia; depois um par entrada/saída por período; as duas últimas são horas e hora extra.
  const pairs = Array.from({ length: result.pairs }, (unused, i) => ({ start: columnName(1 + i * 2), end: columnName(2 + i * 2) }));
  const hoursIndex = 1 + result.pairs * 2;
  const hours = columnName(hoursIndex);
  const extra = columnName(hoursIndex + 1);
  const beforeExtra = columnName(hoursIndex);
  const titles = ['Dia', ...pairs.flatMap((unused, i) => [`Entrada 0${i + 1}`, `Saída 0${i + 1}`]), 'Horas trabalhadas', 'Hora extra'];
  const range = (from, to) => Array.from({ length: to - from + 1 }, (unused, i) => columnName(from + i));
  const extraRule = (row) => ({
    formula: `IF(${hours}${row}>=${config.extraAPartirDe},MAX(0,${hours}${row}-${config.jornada}),0)`,
  });

  const header = [
    config.empresa && `Empresa: ${config.empresa}`,
    config.cnpj && `CNPJ: ${config.cnpj}`,
    whole ? `Mês/Ano de Referência: ${monthName.replace(' de ', '/')}` : `Período: ${formatDate(period.from)} a ${formatDate(period.to)}`,
    config.nome && `Nome Funcionário: ${config.nome}`,
    config.matricula && `Matrícula: ${config.matricula}`,
  ].filter(Boolean);

  const rows = [];
  const row = (number, cells, height) => rows.push(`<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`);

  row(1, [cell('A1', S.freqTitle, ''), cell('B1', S.freqTitle, 'REGISTRO DE FREQ. MANUAL'), ...range(2, hoursIndex + 1).map((c) => cell(`${c}1`, S.freqTitle, ''))],
    logo ? Math.max(30, Math.round(logo.height * 0.75) + 8) : 30);
  row(2, [
    cell('A2', S.freqInfo, header.join('\n')),
    ...range(1, hoursIndex).map((c) => cell(`${c}2`, S.freqInfo, '')),
    cell(`${extra}2`, whole ? S.freqTotal : S.periodTotal, { formula: `SUM(${hours}${first}:${hours}${last})`, value: decimal(result.totalMinutes) }),
  ], 15 * header.length + 6);
  row(3, titles.map((name, i) => cell(`${columnName(i)}3`, S.freqHead, name)), 32);

  days.forEach((day, index) => {
    const r = first + index;
    const sunday = day.weekday === 0;
    const [textStyle, timeStyle] = sunday ? [S.sunText, S.sunTime] : [S.text, S.time];
    const time = (slot, edge) => (slot && slot[edge] !== null ? slot[edge] / 1440 : '');
    row(r, [
      cell(`A${r}`, textStyle, longDay(day)),
      ...pairs.flatMap((pair, i) => [
        cell(`${pair.start}${r}`, timeStyle, time(day.slots[i], 'start')),
        cell(`${pair.end}${r}`, timeStyle, time(day.slots[i], 'end')),
      ]),
      // ROUND ao minuto: a soma das frações de dia pode dar 8,9999999 e a hora extra deixaria de contar.
      cell(`${hours}${r}`, day.minutes >= config.jornada * 60 ? S.ok : S.hours0, {
        formula: `ROUND((${pairs.map((pair) => `(${pair.end}${r}-${pair.start}${r})`).join('+')})*1440,0)/60`, value: decimal(day.minutes),
      }),
      cell(`${extra}${r}`, day.extraMinutes > 0 ? S.ok : sunday ? S.sunHours : S.hours0, { ...extraRule(r), value: decimal(day.extraMinutes) }),
    ]);
  });

  row(signRow, [
    cell(`A${signRow}`, S.sign, 'Assinatura Gestor Imediato'), cell(`B${signRow}`, S.sign, ''),
    cell(`${beforeExtra}${signRow}`, S.sign, config.nome || 'Assinatura do funcionário'), cell(`${extra}${signRow}`, S.sign, ''),
  ]);

  const merges = [`B1:${extra}1`, `A2:${beforeExtra}2`, `A${signRow}:B${signRow}`, `${beforeExtra}${signRow}:${extra}${signRow}`];
  const xml = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + '<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>'
    + `<cols><col min="1" max="1" width="35" customWidth="1"/><col min="2" max="${hoursIndex}" width="11" customWidth="1"/>`
    + `<col min="${hoursIndex + 1}" max="${hoursIndex + 1}" width="14" customWidth="1"/><col min="${hoursIndex + 2}" max="${hoursIndex + 2}" width="22" customWidth="1"/></cols>`
    + `<sheetData>${rows.join('')}</sheetData>`
    + `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>'
    + (logo ? '<drawing r:id="rId1"/>' : '');

  const tabName = whole ? monthName : `${formatDate(period.from).slice(0, 5)} a ${formatDate(period.to).slice(0, 5)}`;
  const name = tabName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
  return workbook({ sheet: { name, xml, logo }, styles: STYLES, now });
}

// Nome do arquivo: folha-frequencia-2026-12.xlsx; período livre: folha-frequencia-2026-10-21-a-2026-11-15.xlsx
export const timesheetFileName = (month, period = null) => (period && !period.wholeMonth
  ? `folha-frequencia-${period.from}-a-${period.to}.xlsx`
  : `folha-frequencia-${period ? period.from.slice(0, 7) : month}.xlsx`);
