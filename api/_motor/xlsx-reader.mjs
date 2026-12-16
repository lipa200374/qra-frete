import { inflateRawSync } from "node:zlib";

function findEocd(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error("Arquivo XLSX inválido: diretório ZIP não encontrado.");
}

function unzipEntries(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const eocd = findEocd(buf);
  const count = buf.readUInt16LE(eocd + 10);
  const centralOffset = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  let p = centralOffset;

  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Arquivo XLSX inválido: entrada ZIP corrompida.");
    const method = buf.readUInt16LE(p + 10);
    const compressedSize = buf.readUInt32LE(p + 20);
    const fileNameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + fileNameLen).toString("utf8");

    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("Arquivo XLSX inválido: cabeçalho ZIP ausente.");
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compressedSize);
    let data;
    if (method === 0) data = Buffer.from(compressed);
    else if (method === 8) data = inflateRawSync(compressed);
    else throw new Error(`Arquivo XLSX usa compressão ZIP não suportada (${method}).`);
    out.set(name.replace(/^\//, ""), data);
    p += 46 + fileNameLen + extraLen + commentLen;
  }
  return out;
}

function xmlDecode(s) {
  return String(s ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`${name}=(?:"([^"]*)"|'([^']*)')`));
  return m ? xmlDecode(m[1] ?? m[2] ?? "") : "";
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const out = [];
  const re = /<(?:(?:\w+):)?si\b[^>]*>([\s\S]*?)<\/(?:(?:\w+):)?si>/g;
  let m;
  while ((m = re.exec(xml))) {
    const parts = [];
    const tr = /<(?:(?:\w+):)?t\b[^>]*>([\s\S]*?)<\/(?:(?:\w+):)?t>/g;
    let tm;
    while ((tm = tr.exec(m[1]))) parts.push(xmlDecode(tm[1]));
    out.push(parts.join(""));
  }
  return out;
}

function colIndex(ref) {
  const letters = String(ref || "").match(/^[A-Z]+/i)?.[0]?.toUpperCase() || "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function parseSheetRows(xml, sharedStrings) {
  const rows = [];
  const rowRe = /<(?:(?:\w+):)?row\b(?![^>]*\/>)[^>]*\br=(?:"(\d+)"|'(\d+)')[^>]*>([\s\S]*?)<\/(?:(?:\w+):)?row>/g;
  let rm;
  while ((rm = rowRe.exec(xml))) {
    const rowNo = Number(rm[1] || rm[2]);
    const arr = [];
    // Importante: células vazias gravadas pelo Excel como <c .../> não podem
    // "engolir" a próxima célula com conteúdo. Ignoramos aqui as auto-fechadas
    // e mantemos os índices pela referência (A1, B1, ...).
    const cellRe = /<(?:(?:\w+):)?c\b(?![^>]*\/>)([^>]*)>([\s\S]*?)<\/(?:(?:\w+):)?c>/g;
    let cm;
    while ((cm = cellRe.exec(rm[3]))) {
      const ref = attr(cm[1], "r");
      const type = attr(cm[1], "t");
      const body = cm[2];
      const idx = colIndex(ref);
      let value = "";
      if (type === "inlineStr") {
        const parts = [];
        const tr = /<(?:(?:\w+):)?t\b[^>]*>([\s\S]*?)<\/(?:(?:\w+):)?t>/g;
        let tm;
        while ((tm = tr.exec(body))) parts.push(xmlDecode(tm[1]));
        value = parts.join("");
      } else {
        const vm = body.match(/<(?:(?:\w+):)?v\b[^>]*>([\s\S]*?)<\/(?:(?:\w+):)?v>/);
        const raw = vm ? xmlDecode(vm[1]) : "";
        if (type === "s") value = sharedStrings[Number(raw)] ?? "";
        else if (type === "str") value = raw;
        else if (raw !== "" && Number.isFinite(Number(raw))) value = Number(raw);
        else value = raw;
      }
      arr[idx] = value;
    }
    rows[rowNo - 1] = arr;
  }
  return rows;
}


function resolveWorksheets(entries) {
  const workbook = entries.get("xl/workbook.xml")?.toString("utf8") || "";
  const rels = entries.get("xl/_rels/workbook.xml.rels")?.toString("utf8") || "";

  const relMap = new Map();
  const rr = /<(?:(?:\w+):)?Relationship\b([^>]*)\/?\s*>/g;
  let rm;
  while ((rm = rr.exec(rels))) {
    const id = attr(rm[1], "Id");
    const target = attr(rm[1], "Target").replace(/^\//, "");
    if (id && target) relMap.set(id, target.startsWith("xl/") ? target : `xl/${target}`);
  }

  const out = [];
  const sr = /<(?:(?:\w+):)?sheet\b([^>]*)\/?\s*>/g;
  let sm;
  while ((sm = sr.exec(workbook))) {
    const name = attr(sm[1], "name") || `Planilha ${out.length + 1}`;
    const rid = attr(sm[1], "r:id") || attr(sm[1], "id");
    const path = relMap.get(rid) || `xl/worksheets/sheet${out.length + 1}.xml`;
    out.push({ name, path });
  }
  if (!out.length) out.push({ name: "Planilha1", path: "xl/worksheets/sheet1.xml" });
  return out;
}

export function readWorksheets(buffer) {
  const entries = unzipEntries(buffer);
  const shared = parseSharedStrings(entries.get("xl/sharedStrings.xml")?.toString("utf8") || "");
  return resolveWorksheets(entries).map(({ name, path }) => {
    const xml = entries.get(path)?.toString("utf8");
    if (!xml) throw new Error(`Arquivo XLSX sem planilha legível: ${name}.`);
    return { name, rows: parseSheetRows(xml, shared) };
  });
}

export function readFirstWorksheet(buffer) {
  const sheets = readWorksheets(buffer);
  if (!sheets.length) throw new Error("Arquivo XLSX sem planilha legível.");
  return sheets[0].rows;
}
