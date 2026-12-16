// Arquivo .xlsx montado no navegador, sem biblioteca: um zip sem compressão com as partes XML mínimas do Excel.
// Nada é enviado a outro serviço; quem chama recebe os bytes e decide como baixar.

// ---------- CRC-32 e zip (método "stored") ----------

const CRC_TABLE = Array.from({ length: 256 }, (unused, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();
export const utf8 = (text) => encoder.encode(text);

// Data e hora no formato do zip (MS-DOS).
function dosStamp(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

// files: [{ name, data: Uint8Array | string }]. Devolve os bytes do zip.
export function zip(files, now = new Date()) {
  const { time, day } = dosStamp(now);
  const chunks = [];
  const central = [];
  let offset = 0;
  const push = (bytes) => { chunks.push(bytes); offset += bytes.length; };

  for (const file of files) {
    const name = utf8(file.name);
    const data = typeof file.data === 'string' ? utf8(file.data) : file.data;
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // versão necessária
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // sem compressão
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);

    central.push({ name, crc, size: data.length, offset });
    push(new Uint8Array(local.buffer));
    push(name);
    push(data);
  }

  const centralStart = offset;
  for (const entry of central) {
    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 20, true);
    head.setUint16(8, 0x0800, true);
    head.setUint16(10, 0, true);
    head.setUint16(12, time, true);
    head.setUint16(14, day, true);
    head.setUint32(16, entry.crc, true);
    head.setUint32(20, entry.size, true);
    head.setUint32(24, entry.size, true);
    head.setUint16(28, entry.name.length, true);
    head.setUint32(42, entry.offset, true);
    push(new Uint8Array(head.buffer));
    push(entry.name);
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length, true);
  end.setUint16(10, central.length, true);
  end.setUint32(12, offset - centralStart, true);
  end.setUint32(16, centralStart, true);
  push(new Uint8Array(end.buffer));

  const out = new Uint8Array(offset);
  let position = 0;
  for (const chunk of chunks) {
    out.set(chunk, position);
    position += chunk.length;
  }
  return out;
}

// ---------- XML ----------

// Caracteres de controle (menos tabulação e quebras de linha), U+FFFE e U+FFFF não são aceitos em XML 1.0.
export const escapeXml = (value) => String(value)
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const columnName = (index) => String.fromCharCode(65 + index); // 0 = A (as planilhas do app têm poucas colunas)

// Uma célula: texto, número ou fórmula (com o valor já calculado, para quem abre sem recalcular).
export function cell(ref, style, value) {
  if (value === undefined || value === null || value === '') return `<c r="${ref}" s="${style}"/>`;
  if (typeof value === 'number') return `<c r="${ref}" s="${style}"><v>${Number.isFinite(value) ? value : 0}</v></c>`;
  if (typeof value === 'object' && 'formula' in value) {
    return `<c r="${ref}" s="${style}"><f>${escapeXml(value.formula)}</f><v>${value.value ?? 0}</v></c>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value).slice(0, 32767))}</t></is></c>`;
}

// ---------- Imagem: tipo e tamanho (PNG e JPEG) ----------

export function dataUrlToBytes(dataUrl) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(dataUrl ?? '');
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  // O tipo vem dos bytes: o nome do arquivo (e a data URL) pode mentir, e o Excel não mostra a imagem.
  return { type: bytes[0] === 0xff ? 'jpeg' : 'png', bytes };
}

export function imageSize({ type, bytes }) {
  if (type === 'png') {
    if (bytes.length < 24) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  let position = 2; // depois de FF D8
  while (position + 9 < bytes.length) {
    if (bytes[position] !== 0xff) return null;
    const marker = bytes[position + 1];
    const length = (bytes[position + 2] << 8) | bytes[position + 3];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) return { height: (bytes[position + 5] << 8) | bytes[position + 6], width: (bytes[position + 7] << 8) | bytes[position + 8] };
    position += 2 + length;
  }
  return null;
}

// ---------- Pasta de trabalho de uma só planilha ----------

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// sheet: { name, xml (conteúdo de <worksheet>), logo?: { type, bytes, width, height } (em pixels, já ajustado) }
// styles: texto do styles.xml.
export function workbook({ sheet, styles, now = new Date() }) {
  const logo = sheet.logo ?? null;
  const files = [
    {
      name: '[Content_Types].xml',
      data: `${HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        + '<Default Extension="xml" ContentType="application/xml"/>'
        + (logo ? `<Default Extension="${logo.type === 'png' ? 'png' : 'jpeg'}" ContentType="image/${logo.type}"/>` : '')
        + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + (logo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : '')
        + '</Types>',
    },
    {
      name: '_rels/.rels',
      data: `${HEADER}<Relationships xmlns="${NS_PKG_REL}"><Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `${HEADER}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets><sheet name="${escapeXml(sheet.name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `${HEADER}<Relationships xmlns="${NS_PKG_REL}">`
        + `<Relationship Id="rId1" Type="${NS_REL}/worksheet" Target="worksheets/sheet1.xml"/>`
        + `<Relationship Id="rId2" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: `${HEADER}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">${sheet.xml}</worksheet>` },
  ];

  if (logo) {
    const emu = (pixels) => Math.round(pixels * 9525);
    files.push(
      {
        name: 'xl/worksheets/_rels/sheet1.xml.rels',
        data: `${HEADER}<Relationships xmlns="${NS_PKG_REL}"><Relationship Id="rId1" Type="${NS_REL}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`,
      },
      {
        name: 'xl/drawings/drawing1.xml',
        data: `${HEADER}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
          + '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from>'
          + `<xdr:ext cx="${emu(logo.width)}" cy="${emu(logo.height)}"/>`
          + '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo" descr="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'
          + `<xdr:blipFill><a:blip xmlns:r="${NS_REL}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>`
          + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(logo.width)}" cy="${emu(logo.height)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>`
          + '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>',
      },
      {
        name: 'xl/drawings/_rels/drawing1.xml.rels',
        data: `${HEADER}<Relationships xmlns="${NS_PKG_REL}"><Relationship Id="rId1" Type="${NS_REL}/image" Target="../media/image1.${logo.type === 'png' ? 'png' : 'jpeg'}"/></Relationships>`,
      },
      { name: `xl/media/image1.${logo.type === 'png' ? 'png' : 'jpeg'}`, data: logo.bytes },
    );
  }
  return zip(files, now);
}
