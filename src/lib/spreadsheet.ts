import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { MAX_IMPORT_BYTES, parseCsv, type SheetTable } from "@/domain/import-sheet";

export function fileKind(name: string): "csv" | "xlsx" | "xls" | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx")) return "xlsx";
  if (lower.endsWith(".xls")) return "xls";
  return null;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function xmlDecode(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&");
}

function colIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

function readXlsx(bytes: Uint8Array): SheetTable {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("That spreadsheet could not be read. It may be damaged or not a real Excel file.");
  }
  const workbook = files["xl/workbook.xml"];
  const rels = files["xl/_rels/workbook.xml.rels"];
  if (!workbook || !rels) throw new Error("That spreadsheet could not be read. It may be damaged or not a real Excel file.");
  const workbookXml = strFromU8(workbook);
  const relsXml = strFromU8(rels);
  const sheetId = /<sheet\b[^>]*r:id="([^"]+)"/.exec(workbookXml)?.[1];
  const target = sheetId
    ? new RegExp(`Id="${sheetId}"[^>]*Target="([^"]+)"`).exec(relsXml)?.[1] ??
      new RegExp(`Target="([^"]+)"[^>]*Id="${sheetId}"`).exec(relsXml)?.[1]
    : null;
  const sheetPath = target ? `xl/${target.replace(/^\//, "").replace(/^xl\//, "")}` : "xl/worksheets/sheet1.xml";
  const sheetXml = files[sheetPath] ?? files["xl/worksheets/sheet1.xml"];
  if (!sheetXml) throw new Error("The workbook has no sheets.");
  const shared: string[] = [];
  const sharedXml = files["xl/sharedStrings.xml"];
  if (sharedXml) {
    const text = strFromU8(sharedXml);
    for (const item of text.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const parts = [...item[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => xmlDecode(part[1]));
      shared.push(parts.join(""));
    }
  }
  const rows = new Map<number, string[]>();
  const sheetText = strFromU8(sheetXml);
  for (const cell of sheetText.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g)) {
    const attrs = cell[1] ?? cell[3] ?? "";
    const body = cell[2] ?? "";
    const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
    if (!ref) continue;
    const rowNumber = Number(/\d+/.exec(ref)?.[0] ?? "0");
    const column = colIndex(ref);
    const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? "";
    let value = "";
    if (type === "inlineStr") value = xmlDecode(/<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1] ?? "");
    else {
      const raw = xmlDecode(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
      value = type === "s" ? (shared[Number(raw)] ?? "") : raw;
    }
    const row = rows.get(rowNumber) ?? [];
    row[column] = value.trim();
    rows.set(rowNumber, row);
  }
  const ordered = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row);
  if (ordered.length === 0) throw new Error("The spreadsheet is empty.");
  const width = Math.max(...ordered.map((row) => row.length));
  const filled = ordered.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ""));
  const headers = filled[0].map((header) => header.trim());
  if (headers.every((header) => header === "")) throw new Error("The spreadsheet has no column headings.");
  return {
    headers,
    rows: filled.slice(1).map((row) => headers.map((_, index) => row[index] ?? "")).filter((row) => row.some((value) => value !== "")),
  };
}

function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}
function u32(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function readOleWorkbook(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 512) throw new Error("short");
  const sectorSize = 1 << u16(bytes, 0x1e);
  const fatSectors = u32(bytes, 0x2c);
  const dirStart = u32(bytes, 0x30);
  const fatIds: number[] = [];
  for (let i = 0; i < 109; i += 1) {
    const id = u32(bytes, 0x4c + i * 4);
    if (id < 0xfffffffa) fatIds.push(id);
  }
  if (fatIds.length < fatSectors) throw new Error("fat");
  const fat: number[] = [];
  for (const id of fatIds.slice(0, fatSectors)) {
    const start = 512 + id * sectorSize;
    for (let i = 0; i < sectorSize; i += 4) fat.push(u32(bytes, start + i));
  }
  const readChain = (start: number, size: number): Uint8Array => {
    const out = new Uint8Array(size);
    let sector = start;
    let written = 0;
    const seen = new Set<number>();
    while (sector < 0xfffffffa && written < size) {
      if (seen.has(sector) || seen.size > 100000) throw new Error("loop");
      seen.add(sector);
      const offset = 512 + sector * sectorSize;
      const take = Math.min(sectorSize, size - written);
      out.set(bytes.subarray(offset, offset + take), written);
      written += take;
      sector = fat[sector] ?? 0xfffffffe;
    }
    return out;
  };
  const readChainAll = (start: number): Uint8Array => {
    const parts: Uint8Array[] = [];
    let sector = start;
    const seen = new Set<number>();
    while (sector < 0xfffffffa) {
      if (seen.has(sector) || seen.size > 100000) throw new Error("loop");
      seen.add(sector);
      const offset = 512 + sector * sectorSize;
      parts.push(bytes.subarray(offset, offset + sectorSize));
      sector = fat[sector] ?? 0xfffffffe;
    }
    const out = new Uint8Array(parts.length * sectorSize);
    parts.forEach((part, index) => out.set(part, index * sectorSize));
    return out;
  };
  const directory = readChainAll(dirStart);
  const miniCutoff = u32(bytes, 0x38) || 4096;
  let rootStart = 0;
  let rootSize = 0;
  let bookStart = 0;
  let bookSize = 0;
  for (let offset = 0; offset + 128 <= directory.length; offset += 128) {
    const nameLen = u16(directory, offset + 64);
    const kind = directory[offset + 66];
    if (kind === 5) {
      rootStart = u32(directory, offset + 116);
      rootSize = u32(directory, offset + 120);
    }
    if (nameLen < 2) continue;
    let name = "";
    for (let i = 0; i < nameLen - 2; i += 2) name += String.fromCharCode(u16(directory, offset + i));
    if (name === "Workbook" || name === "Book") {
      bookStart = u32(directory, offset + 116);
      bookSize = u32(directory, offset + 120);
    }
  }
  if (bookSize <= 0 || bookSize > MAX_IMPORT_BYTES) throw new Error("size");
  if (bookSize >= miniCutoff) return readChain(bookStart, bookSize);
  const miniFatStart = u32(bytes, 0x3c);
  const miniFatBytes = readChainAll(miniFatStart);
  const miniFat: number[] = [];
  for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) miniFat.push(u32(miniFatBytes, i));
  const miniStream = readChain(rootStart, rootSize);
  const out = new Uint8Array(bookSize);
  let sector = bookStart;
  let written = 0;
  const seen = new Set<number>();
  while (sector < 0xfffffffa && written < bookSize) {
    if (seen.has(sector) || seen.size > 100000) throw new Error("loop");
    seen.add(sector);
    const take = Math.min(64, bookSize - written);
    out.set(miniStream.subarray(sector * 64, sector * 64 + take), written);
    written += take;
    sector = miniFat[sector] ?? 0xfffffffe;
  }
  return out;
}

function biffString(data: Uint8Array, offset: number): { text: string; next: number } {
  const chars = u16(data, offset);
  const flags = data[offset + 2] ?? 0;
  let cursor = offset + 3;
  const wide = (flags & 0x01) !== 0;
  let text = "";
  if (wide) {
    for (let i = 0; i < chars; i += 1) text += String.fromCharCode(u16(data, cursor + i * 2));
    cursor += chars * 2;
  } else {
    for (let i = 0; i < chars; i += 1) text += String.fromCharCode(data[cursor + i] ?? 0);
    cursor += chars;
  }
  return { text, next: cursor };
}

function readXls(bytes: Uint8Array): SheetTable {
  let stream: Uint8Array;
  try {
    stream = readOleWorkbook(bytes);
  } catch {
    throw new Error("That spreadsheet could not be read. It may be damaged or not a real Excel file.");
  }
  const shared: string[] = [];
  const cells = new Map<string, string>();
  let offset = 0;
  let inSheet = false;
  let sawSheet = false;
  while (offset + 4 <= stream.length) {
    const type = u16(stream, offset);
    const length = u16(stream, offset + 2);
    const data = stream.subarray(offset + 4, offset + 4 + length);
    offset += 4 + length;
    if (type === 0x0809) {
      const kind = u16(data, 2);
      inSheet = kind === 0x0010;
      if (inSheet) sawSheet = true;
    }
    if (type === 0x000a) inSheet = false;
    if (type === 0x00fc) {
      const unique = u32(data, 4);
      let cursor = 8;
      for (let i = 0; i < unique && cursor + 3 <= data.length; i += 1) {
        const flags = data[cursor + 2] ?? 0;
        const parsed = biffString(data, cursor);
        shared.push(parsed.text);
        cursor = parsed.next;
        if (flags & 0x08) {
          const runs = u16(data, cursor);
          cursor += 2 + runs * 4;
        }
        if (flags & 0x04) {
          const extra = u32(data, cursor);
          cursor += 4 + extra;
        }
      }
    }
    if (!inSheet && type !== 0x00fc) continue;
    if (type === 0x00fd) {
      const row = u16(data, 0);
      const col = u16(data, 2);
      const index = u32(data, 6);
      cells.set(`${row}:${col}`, shared[index] ?? "");
    } else if (type === 0x0203) {
      const row = u16(data, 0);
      const col = u16(data, 2);
      const view = new DataView(data.buffer, data.byteOffset + 6, 8);
      cells.set(`${row}:${col}`, String(view.getFloat64(0, true)));
    } else if (type === 0x0204) {
      const row = u16(data, 0);
      const col = u16(data, 2);
      cells.set(`${row}:${col}`, biffString(data, 6).text);
    } else if (type === 0x027e) {
      const row = u16(data, 0);
      const col = u16(data, 2);
      cells.set(`${row}:${col}`, String(decodeRk(u32(data, 6))));
    }
  }
  if (!sawSheet || cells.size === 0) throw new Error("The spreadsheet is empty.");
  let maxRow = 0;
  let maxCol = 0;
  for (const key of cells.keys()) {
    const [row, col] = key.split(":").map(Number);
    maxRow = Math.max(maxRow, row);
    maxCol = Math.max(maxCol, col);
  }
  const matrix: string[][] = [];
  for (let row = 0; row <= maxRow; row += 1) {
    const line: string[] = [];
    for (let col = 0; col <= maxCol; col += 1) line.push((cells.get(`${row}:${col}`) ?? "").trim());
    matrix.push(line);
  }
  const headers = matrix[0].map((header) => header.trim());
  if (headers.every((header) => header === "")) throw new Error("The spreadsheet has no column headings.");
  return {
    headers,
    rows: matrix.slice(1).filter((row) => row.some((value) => value !== "")),
  };
}

function decodeRk(value: number): number {
  const divided = (value & 0x01) !== 0;
  let number: number;
  if ((value & 0x02) !== 0) number = value >> 2;
  else {
    const buffer = new ArrayBuffer(8);
    new DataView(buffer).setUint32(4, value & 0xfffffffc, true);
    number = new DataView(buffer).getFloat64(0, true);
  }
  return divided ? number / 100 : number;
}

export async function readSpreadsheet(bytes: Uint8Array, filename: string): Promise<SheetTable> {
  if (bytes.byteLength === 0) throw new Error("The file is empty.");
  if (bytes.byteLength > MAX_IMPORT_BYTES) {
    throw new Error("That file is larger than 5 MB. Split it into smaller spreadsheets.");
  }
  const kind = fileKind(filename);
  if (!kind) throw new Error("Upload a .csv, .xlsx, or .xls spreadsheet.");
  if (kind === "csv") return parseCsv(new TextDecoder("utf-8").decode(bytes));
  const zip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const ole = bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  if (kind === "xlsx") {
    if (!zip) throw new Error("That spreadsheet could not be read. It may be damaged or not a real Excel file.");
    return readXlsx(bytes);
  }
  if (zip) return readXlsx(bytes);
  if (!ole) throw new Error("That spreadsheet could not be read. It may be damaged or not a real Excel file.");
  return readXls(bytes);
}

export async function workbookFromRows(rows: string[][]): Promise<Uint8Array> {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, col) => {
          const ref = `${columnName(col)}${rowIndex + 1}`;
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");
  const files = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Complaints" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
    ),
  };
  return zipSync(files);
}

function columnName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export async function templateXlsx(): Promise<Uint8Array> {
  return workbookFromRows([
    [
      "Reference",
      "Complainant name",
      "Complainant email",
      "Complainant phone",
      "Complainant address",
      "Respondent",
      "Respondent email",
      "Respondent address",
      "Summary",
      "Sector",
      "Date received",
      "Stage",
      "Deadline",
      "Note",
    ],
    [
      "PORTAL-1001",
      "Ada Example",
      "ada@example.test",
      "08030000000",
      "1 Sample Street, Abuja",
      "Example Retail Ltd",
      "care@example-retail.test",
      "14 Sample Market Road, Enugu",
      "A paid item was not delivered and the shop will not answer.",
      "E-commerce and retail",
      "26/12/2026",
      "received",
      "",
      "Pasted from the portal.",
    ],
  ]);
}
