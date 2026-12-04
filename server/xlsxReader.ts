import zlib from 'node:zlib';

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)));
}

/**
 * Minimal zero-dependency ZIP central-directory extractor for reading .xlsx XML entries
 * using Node's built-in `zlib.inflateRawSync`. Enforces strict entry size limits to stay
 * safe against zip bombs.
 */
function readZipEntries(buf: Buffer): Map<string, Buffer> {
  const MAX_UNCOMPRESSED_BYTES = 5 * 1024 * 1024; // 5 MB safety ceiling
  const entries = new Map<string, Buffer>();

  // Locate End of Central Directory record (signature 0x06054b50)
  let eocdOffset = -1;
  const searchStart = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid .xlsx file (missing ZIP directory).');
  }

  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const cdEnd = cdOffset + cdSize;
  if (cdOffset < 0 || cdEnd > buf.length) {
    throw new Error('Invalid .xlsx archive bounds.');
  }

  let totalUncompressed = 0;
  let pos = cdOffset;
  while (pos + 46 <= cdEnd) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    // Only extract the workbook XML files we actually need
    if (name !== 'xl/sharedStrings.xml' && name !== 'xl/worksheets/sheet1.xml') {
      continue;
    }

    if (uncompressedSize > MAX_UNCOMPRESSED_BYTES || totalUncompressed + uncompressedSize > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('Excel sheet exceeds maximum allowed size (5 MB).');
    }

    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Corrupt .xlsx entry header.');
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataSlice = buf.subarray(dataStart, dataStart + compressedSize);

    let out: Buffer;
    if (method === 0) {
      out = Buffer.from(dataSlice);
    } else if (method === 8) {
      out = zlib.inflateRawSync(dataSlice, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
    } else {
      throw new Error(`Unsupported .xlsx compression method (${method}).`);
    }

    totalUncompressed += out.length;
    entries.set(name, out);
  }

  return entries;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Extracts the first worksheet (`xl/worksheets/sheet1.xml`) of an `.xlsx` Buffer
 * into standard CSV text so it flows directly through `parseMemberDirectoryCsv`.
 */
export function convertXlsxBufferToCsv(buf: Buffer): string {
  const entries = readZipEntries(buf);
  const sheetBuf = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetBuf) {
    throw new Error('Could not find worksheet data inside the .xlsx file.');
  }

  const sharedStrings: string[] = [];
  const ssBuf = entries.get('xl/sharedStrings.xml');
  if (ssBuf) {
    const ssXml = ssBuf.toString('utf8');
    for (const si of ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      let text = '';
      for (const t of si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
        text += decodeXmlEntities(t[1]);
      }
      sharedStrings.push(text);
    }
  }

  const sheetXml = sheetBuf.toString('utf8');
  const csvLines: string[] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const refMatch = /r="([A-Z]+)\d+"/.exec(attrs);
      const colLetters = refMatch ? refMatch[1] : '';
      let colIdx = 0;
      for (let i = 0; i < colLetters.length; i++) {
        colIdx = colIdx * 26 + (colLetters.charCodeAt(i) - 64);
      }
      colIdx -= 1;
      if (colIdx < 0) continue;

      const typeMatch = /t="([^"]+)"/.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : '';
      let value = '';

      if (cellType === 'inlineStr') {
        for (const t of body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
          value += decodeXmlEntities(t[1]);
        }
      } else {
        const vMatch = /<v>([\s\S]*?)<\/v>/.exec(body);
        const rawV = vMatch ? vMatch[1] : '';
        if (cellType === 's') {
          value = sharedStrings[Number(rawV)] ?? '';
        } else {
          value = decodeXmlEntities(rawV);
        }
      }

      while (cells.length < colIdx) cells.push('');
      cells[colIdx] = value;
    }

    if (cells.some((c) => c.trim().length > 0)) {
      csvLines.push(cells.map(escapeCsvCell).join(','));
    }
  }

  return csvLines.join('\n');
}
