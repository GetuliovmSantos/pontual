import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cell, crc32, dataUrlToBytes, escapeXml, imageSize, utf8, zip,
} from '../src/xlsx.js';
import { buildTimesheet } from '../src/timesheet.js';
import { buildClassReport } from '../src/classreport.js';
import { classReportXlsx } from '../src/classreportxlsx.js';
import { timesheetFileName, timesheetXlsx } from '../src/timesheetxlsx.js';

// Leitor mínimo de zip "stored": confere o que o arquivo gerado promete na lista central.
function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  assert.equal(view.getUint32(eocd, true), 0x06054b50, 'fim do zip');
  const count = view.getUint16(eocd + 10, true);
  let position = view.getUint32(eocd + 16, true);
  const files = new Map();
  for (let i = 0; i < count; i += 1) {
    assert.equal(view.getUint32(position, true), 0x02014b50);
    const [crc, size, nameLength, offset] = [view.getUint32(position + 16, true), view.getUint32(position + 24, true),
      view.getUint16(position + 28, true), view.getUint32(position + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(position + 46, position + 46 + nameLength));
    assert.equal(view.getUint32(offset, true), 0x04034b50);
    const start = offset + 30 + view.getUint16(offset + 26, true);
    const data = bytes.subarray(start, start + size);
    assert.equal(crc32(data), crc, `CRC de ${name}`);
    files.set(name, data);
    position += 46 + nameLength;
  }
  return files;
}
const text = (files, name) => new TextDecoder().decode(files.get(name));

// Confere só o essencial de um XML: abre e fecha as mesmas tags, na ordem.
function assertBalanced(xml, name) {
  const stack = [];
  for (const [, closing, tag, selfClosing] of xml.replaceAll(/<\?.*?\?>/gs, '').matchAll(/<(\/?)([A-Za-z][\w:.-]*)(?:\s[^>]*?)?(\/?)>/g)) {
    if (selfClosing) continue;
    if (closing) assert.equal(stack.pop(), tag, `${name}: </${tag}> fora de ordem`);
    else stack.push(tag);
  }
  assert.deepEqual(stack, [], `${name}: tags sem fechar`);
}

// PNG de 1 pixel e JPEG mínimo só com o cabeçalho do quadro (suficiente para ler o tamanho).
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const png = (width, height) => {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return { type: 'png', bytes };
};
const jpeg = (width, height) => ({
  type: 'jpeg',
  bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 0, 0]),
});
const toDataUrl = ({ type, bytes }) => `data:image/${type};base64,${btoa(String.fromCharCode(...bytes))}`;

const SINCE = 36526;
const records = [
  { id: 'a', date: '2026-11-03', shift: 'Manhã', activity: 'Aula', type: 'Extra', start: 480, end: 720, note: '' },
  { id: 'b', date: '2026-11-03', shift: 'Tarde', activity: 'Aula', type: 'Extra', start: 780, end: 1080, note: '' }, // 9 h no dia
  { id: 'c', date: '2026-11-07', shift: 'Manhã', activity: 'Aula', type: 'Extra', start: 540, end: 720, note: '' }, // sábado
];
const result = (report = {}) => buildTimesheet({ records, params: [[SINCE, 'valorHora', 1]], conversion: [], month: '2026-11', report, rows: [] });
const sheetOf = (files) => text(files, 'xl/worksheets/sheet1.xml');

test('CRC-32 confere com o valor conhecido de "123456789"', () => {
  assert.equal(crc32(utf8('123456789')), 0xcbf43926);
});

test('zip: ida e volta com nomes acentuados, bytes iguais e CRC correto', () => {
  const data = Uint8Array.from({ length: 300 }, (unused, i) => i % 256);
  const files = unzip(zip([{ name: 'a/ç.bin', data }, { name: 'b.txt', data: 'olá' }], new Date(2026, 11, 7, 10, 30)));
  assert.deepEqual([...files.keys()], ['a/ç.bin', 'b.txt']);
  assert.deepEqual([...files.get('a/ç.bin')], [...data]);
  assert.equal(text(files, 'b.txt'), 'olá');
});

test('XML: caracteres especiais escapados e caracteres de controle removidos', () => {
  assert.equal(escapeXml('A & B <c> "d"\u0001'), 'A &amp; B &lt;c&gt; &quot;d&quot;');
  assert.match(cell('A1', 2, 'x < y & z'), /x &lt; y &amp; z/);
  assert.equal(cell('A1', 2, ''), '<c r="A1" s="2"/>');
  assert.equal(cell('B2', 4, 1.5), '<c r="B2" s="4"><v>1.5</v></c>');
  assert.equal(cell('C3', 4, { formula: 'SUM(A1:A2)', value: 3 }), '<c r="C3" s="4"><f>SUM(A1:A2)</f><v>3</v></c>');
});

test('imagens: tamanho de PNG e de JPEG, e recusa de outros formatos', () => {
  assert.deepEqual(imageSize(png(300, 120)), { width: 300, height: 120 });
  assert.deepEqual(imageSize(jpeg(640, 200)), { width: 640, height: 200 });
  assert.equal(dataUrlToBytes('data:image/webp;base64,AAAA'), null);
  assert.equal(dataUrlToBytes('data:text/html;base64,AAAA'), null);
  assert.deepEqual(imageSize(dataUrlToBytes(PNG_1X1)), { width: 1, height: 1 });
});

test('folha: partes obrigatórias, XML bem formado e nome do arquivo', () => {
  const files = unzip(timesheetXlsx({ result: result(), monthName: 'Novembro de 2026' }));
  for (const name of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) {
    assert.ok(files.has(name), name);
    assertBalanced(text(files, name), name);
  }
  assert.equal([...files.keys()][0], '[Content_Types].xml');
  assert.ok(![...files.keys()].some((name) => name.includes('drawing') || name.includes('media')), 'sem logo, sem desenho');
  assert.equal(timesheetFileName('2026-11'), 'folha-frequencia-2026-11.xlsx');
});

test('folha: um dia por linha, horários como fração do dia, fórmulas e totais com o valor já calculado', () => {
  const xml = sheetOf(unzip(timesheetXlsx({ result: result(), monthName: 'Novembro de 2026' })));
  assert.equal((xml.match(/<row r="/g) ?? []).length, 3 + 30 + 1, 'cabeçalho, 30 dias e assinaturas; sem linha de total');
  // 03/11 é terça-feira e fica na linha 6 (a linha 4 é 01/11).
  assert.match(xml, /<c r="A6" s="2" t="inlineStr"><is><t xml:space="preserve">terça-feira, novembro 03, 2026<\/t>/);
  assert.match(xml, new RegExp(`<c r="B6" s="3"><v>${480 / 1440}</v>`));
  assert.match(xml, new RegExp(`<c r="E6" s="3"><v>${1080 / 1440}</v>`));
  assert.match(xml, /<f>ROUND\(\(\(C6-B6\)\+\(E6-D6\)\)\*1440,0\)\/60<\/f><v>9<\/v>/);
  // 9 h no dia: 1 h extra, com a regra escrita na fórmula (não depende de recalcular em outro lugar).
  assert.match(xml, /<f>IF\(F6&gt;=9,MAX\(0,F6-8\),0\)<\/f><v>1<\/v>/);
  assert.match(xml, /<c r="G2" s="16"><f>SUM\(F4:F33\)<\/f><v>12<\/v>/);
});

test('folha: domingo em vermelho, jornada em verde e regras de hora extra do cabeçalho', () => {
  const xml = sheetOf(unzip(timesheetXlsx({ result: result({ jornadaHoras: '7', extraAPartirDeHoras: '8' }), monthName: 'Novembro de 2026' })));
  assert.match(xml, /<c r="A4" s="18" t="inlineStr"><is><t xml:space="preserve">domingo, novembro 01, 2026/);
  assert.match(xml, /<c r="A10" s="2" t="inlineStr"><is><t xml:space="preserve">sábado, novembro 07, 2026/);
  assert.match(xml, /<c r="F6" s="22">/);
  assert.match(xml, /<f>IF\(F6&gt;=8,MAX\(0,F6-7\),0\)<\/f><v>2<\/v>/);
});

test('folha: cabeçalho com só o que foi preenchido, escapado, e células mescladas', () => {
  const report = { empresa: 'Escola A & B', nome: 'Pessoa <X>', matricula: '12' };
  const xml = sheetOf(unzip(timesheetXlsx({ result: result(report), monthName: 'Novembro de 2026' })));
  assert.match(xml, /Empresa: Escola A &amp; B\nMês\/Ano de Referência: Novembro\/2026\nNome Funcionário: Pessoa &lt;X&gt;\nMatrícula: 12/);
  assert.ok(!xml.includes('CNPJ'));
  assert.match(xml, /<mergeCell ref="B1:G1"\/>.*<mergeCell ref="A2:F2"\/>/s);
  assert.match(xml, /Assinatura Gestor Imediato/);
  assert.match(xml, /<t xml:space="preserve">Pessoa &lt;X&gt;<\/t>/);
  assert.match(xml, /fitToPage="1"/);
});

test('folha com logo: desenho, relações e imagem, ajustada ao espaço sem ampliar', () => {
  const big = timesheetXlsx({ result: result(), monthName: 'Novembro de 2026', logoDataUrl: toDataUrl(png(880, 280)) });
  const files = unzip(big);
  for (const name of ['xl/drawings/drawing1.xml', 'xl/drawings/_rels/drawing1.xml.rels', 'xl/worksheets/_rels/sheet1.xml.rels', 'xl/media/image1.png']) {
    assert.ok(files.has(name), name);
  }
  assertBalanced(text(files, 'xl/drawings/drawing1.xml'), 'drawing1');
  assert.match(sheetOf(files), /<drawing r:id="rId1"\/>/);
  assert.match(text(files, '[Content_Types].xml'), /Extension="png" ContentType="image\/png"/);
  // 880 x 280 cabe em 220 x 70: escala 0,25 -> 220 x 70 px (em EMU, 9525 por pixel).
  assert.match(text(files, 'xl/drawings/drawing1.xml'), new RegExp(`<xdr:ext cx="${220 * 9525}" cy="${70 * 9525}"/>`));

  const small = unzip(timesheetXlsx({ result: result(), monthName: 'Novembro de 2026', logoDataUrl: toDataUrl(jpeg(100, 40)) }));
  assert.match(text(small, 'xl/drawings/drawing1.xml'), new RegExp(`<xdr:ext cx="${100 * 9525}" cy="${40 * 9525}"/>`));
  assert.ok(small.has('xl/media/image1.jpeg'));
});

test('logo inválido não impede gerar a folha', () => {
  const files = unzip(timesheetXlsx({ result: result(), monthName: 'Novembro de 2026', logoDataUrl: 'data:image/png;base64,AAAA' }));
  assert.ok(!files.has('xl/drawings/drawing1.xml'));
  assert.ok(files.has('xl/worksheets/sheet1.xml'));
});

test('folha com três pares: colunas, fórmulas, mesclagens e assinaturas se ajustam', () => {
  const three = [...records, { id: 'd', date: '2026-11-03', shift: 'Noite', activity: 'Aula', type: 'Extra', start: 1125, end: 1305, note: '' }];
  const data = buildTimesheet({ records: three, params: [], conversion: [], month: '2026-11', report: {}, rows: [] });
  const xml = sheetOf(unzip(timesheetXlsx({ result: data, monthName: 'Novembro de 2026' })));
  assert.match(xml, /Entrada 03/);
  assert.match(xml, /<f>ROUND\(\(\(C6-B6\)\+\(E6-D6\)\+\(G6-F6\)\)\*1440,0\)\/60<\/f><v>12<\/v>/);
  assert.match(xml, /<f>IF\(H6&gt;=9,MAX\(0,H6-8\),0\)<\/f><v>4<\/v>/);
  assert.match(xml, /<mergeCell ref="B1:I1"\/>.*<mergeCell ref="A2:H2"\/>/s);
  assert.match(xml, /<mergeCell ref="H36:I36"\/>/);
});

test('período livre: cabeçalho "Período", total do período e nome do arquivo com as datas', () => {
  const custom = buildTimesheet({
    records: [], params: [], conversion: [], from: '2026-10-21', to: '2026-11-15', report: {}, rows: [], today: '2026-11-30',
  });
  const xml = sheetOf(unzip(timesheetXlsx({ result: custom, monthName: 'Outubro de 2026' })));
  assert.match(xml, /Período: 21\/10\/2026 a 15\/11\/2026/);
  assert.match(xml, /<c r="G2" s="23">/); // "Horas no Período" no topo
  assert.ok(!xml.includes('Total do'));
  assert.equal(timesheetFileName('2026-10', custom.period), 'folha-frequencia-2026-10-21-a-2026-11-15.xlsx');
  assert.equal(timesheetFileName('2026-11'), 'folha-frequencia-2026-11.xlsx');
});

test('Excel do relatório de sala: título, instrutor, período, linhas e total com fórmula', () => {
  const SINCE = 36526;
  const result = buildClassReport({
    records: [{ id: 'r', date: '2026-10-21', shift: 'Manhã', activity: 'Aula', type: 'Sala', start: 430, end: 750, note: 'Turma X' }],
    params: [[SINCE, 'noiteMinutosHoraAula', 45]], conversion: [[SINCE, 320, 360]],
    classes: [{ name: 'Turma X', course: 'Cibersistemas', unit: 'Manutenção', code: '' }], from: '2026-10-21', to: '2026-11-15',
  });
  const xml = sheetOf(unzip(classReportXlsx({ result, instructor: 'Pessoa Exemplo', whole: false, monthName: 'Outubro de 2026' })));
  assert.match(xml, /RELATÓRIO DE HORAS</);
  assert.match(xml, /INSTRUTOR:.*Pessoa Exemplo/s);
  assert.match(xml, /PERÍODO:.*21\/10\/2026 a 15\/11\/2026/s);
  assert.match(xml, /Cibersistemas/);
  assert.match(xml, /SUM\(C5:C5\)/);
  const whole = sheetOf(unzip(classReportXlsx({ result, instructor: 'P', whole: true, monthName: 'Outubro de 2026' })));
  assert.match(whole, /RELATÓRIO DE HORAS MENSAL/);
});

test('XML: U+FFFE e U+FFFF saem, e o texto da célula respeita o limite do Excel', () => {
  assert.equal(escapeXml('a\uFFFFb\uFFFEc'), 'abc');
  assert.equal(cell('A1', 2, 'x'.repeat(40000)).match(/x+/g).at(-1).length, 32767);
});

test('imagem JPEG com nome .png: o tipo vem dos bytes', () => {
  const image = dataUrlToBytes(toDataUrl(jpeg(100, 40)).replace('image/jpeg', 'image/png'));
  assert.equal(image.type, 'jpeg');
  assert.deepEqual(imageSize(image), { width: 100, height: 40 });
});

test('Excel: a célula de texto quebra a linha, para curso e unidade não saírem cortados', () => {
  const styles = text(unzip(classReportXlsx({
    result: { rows: [], from: '2026-10-01', to: '2026-10-31', totalMinutes: 0 }, instructor: 'P', whole: true, monthName: 'Outubro de 2026',
  })), 'xl/styles.xml');
  const xfs = styles.split('<cellXfs')[1].match(/<xf [^>]*?(\/>|>.*?<\/xf>)/g);
  assert.match(xfs[2], /wrapText="1"/);
});

// Valores gravados nas células de uma coluna, da linha "first" à "last".
const columnValues = (xml, column, first, last) => [...xml.matchAll(new RegExp(`<c r="${column}(\\d+)"[^>]*>(?:<f>[^<]*</f>)?<v>([^<]+)</v>`, 'g'))]
  .filter(([, row]) => Number(row) >= first && Number(row) <= last).map(([, , value]) => Number(value));
const sum = (values) => values.reduce((total, value) => total + value, 0);

test('Excel de sala: as linhas guardam o tempo exato, e a soma delas é o total da tela', () => {
  const rows = ['A', 'B', 'C'].map((course) => ({ course, unit: 'U', minutes: 80 }));
  const files = unzip(classReportXlsx({
    result: { rows, from: '2026-10-01', to: '2026-10-31', totalMinutes: 240 }, instructor: 'P', whole: true, monthName: 'Outubro de 2026',
  }));
  const values = columnValues(sheetOf(files), 'C', 5, 16);
  assert.equal(values.length, 3);
  assert.equal(sum(values), 4);
  assert.match(sheetOf(files), /<f>SUM\(C5:C7\)<\/f><v>4<\/v>/);
  const xfs = text(files, 'xl/styles.xml').split('<cellXfs')[1].match(/<xf [^>]*?(\/>|>.*?<\/xf>)/g);
  for (const style of [29, 31]) assert.match(xfs[style], /numFmtId="2"/, 'duas casas: 0.00');
});

test('folha: dias de 5 h 20 somam o total exato, sem arredondar cada linha', () => {
  const shifts = ['03', '04', '05'].map((d) => ({ id: d, date: `2026-11-${d}`, shift: 'Manhã', activity: 'Aula', type: 'Extra', start: 430, end: 750, note: '' }));
  const data = buildTimesheet({ records: shifts, params: [], conversion: [], month: '2026-11', report: {}, rows: [] });
  const xml = sheetOf(unzip(timesheetXlsx({ result: data, monthName: 'Novembro de 2026' })));
  assert.equal(sum(columnValues(xml, 'F', 4, 33)), 16);
  assert.match(xml, /<c r="G2" s="16"><f>SUM\(F4:F33\)<\/f><v>16<\/v>/);
});

test('Excel da folha: título preto sobre o azul-claro, como na tela', () => {
  const styles = text(unzip(timesheetXlsx({ result: result(), monthName: 'Novembro de 2026' })), 'xl/styles.xml');
  assert.match(styles, /<sz val="18"\/><color rgb="FF000000"\/>/);
});
