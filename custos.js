/* RAGAGI PRO · Meus custos
 * Mesma ficha de levantamento de custos do Simulador PRO (Base de custos), no celular:
 * baixar a planilha, enviar preenchida, conferir a prévia e aplicar.
 * Os custos ficam na conta (tabela qra_custos) e só valem nos cálculos para assinantes.
 */
(function () {
function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colName(n) {
  let s = "";
  while (n > 0) { n--; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26); }
  return s;
}

function cell(ref, value, style = 0, formula = "") {
  const isNum = typeof value === "number" && Number.isFinite(value);
  if (formula) {
    const f = String(formula).replace(/^=/, "");
    if (isNum) return `<c r="${ref}" s="${style}" t="n"><f>${esc(f)}</f><v>${value}</v></c>`;
    if (value === "" || value === null || value === undefined) return `<c r="${ref}" s="${style}"><f>${esc(f)}</f></c>`;
    return `<c r="${ref}" s="${style}" t="str"><f>${esc(f)}</f><v>${esc(value)}</v></c>`;
  }
  if (isNum) return `<c r="${ref}" s="${style}" t="n"><v>${value}</v></c>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${esc(value)}</t></is></c>`;
}

function isMoneyHeader(h) {
  return /(PEDÁGIO|PEDAGIO|VALOR|FRETE|IMPOSTO|ICMS|CUSTO|RESULTADO|LUCRO|FATURAMENTO|DIÁRIA|DIARIA|AGENCIAMENTO)/i.test(h) && !/%/.test(h);
}

function isPercentHeader(h) { return /%|SIMPLES\s*NACIONAL/i.test(String(h || "")); }

function sheetXml(titleOrSpec, subtitleArg, headersArg, rowsArg) {
  const spec = typeof titleOrSpec === "object"
    ? titleOrSpec
    : { title: titleOrSpec, subtitle: subtitleArg, headers: headersArg, rows: rowsArg };
  const title = spec.title || spec.name || "RAGAGI SIMULADOR";
  const subtitle = spec.subtitle || "Relatório técnico gerado pelo RAGAGI SIMULADOR";
  const visibleHeaders = spec.headers || [];
  const hiddenHeaders = spec.hiddenHeaders || [];
  const headers = [...visibleHeaders, ...hiddenHeaders];
  const rows = spec.rows || [];
  const approvedLayout = Array.isArray(spec.groupHeaders) && spec.groupHeaders.length > 0;
  const headerRow = approvedLayout ? 3 : 4;
  const firstDataRow = headerRow + 1;
  const widths = headers.map((h, i) => {
    if (i >= visibleHeaders.length) return 12;
    const custom = spec.columnWidths?.[i];
    return custom || Math.min(34, Math.max(12, String(h).length + 3));
  });
  const maxCol = colName(headers.length || 1);
  const visibleMaxCol = colName(visibleHeaders.length || 1);
  const titleMaxCol = colName(Math.max(1, Math.min(Number(spec.titleEnd || visibleHeaders.length || 1), visibleHeaders.length || 1)));
  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  out.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  out.push(`<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${firstDataRow}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`);
  out.push('<cols>');
  widths.forEach((w, i) => {
    const hidden = i >= visibleHeaders.length ? ' hidden="1"' : '';
    out.push(`<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${hidden}/>`);
  });
  out.push('</cols><sheetData>');
  out.push(`<row r="1" ht="26"><c r="A1" s="${approvedLayout ? 9 : 4}" t="inlineStr"><is><t>${esc(title)}</t></is></c></row>`);
  if (approvedLayout) {
    const cells = [];
    (spec.groupHeaders || []).forEach((g) => {
      const ref = `${colName(g.start)}2`;
      cells.push(cell(ref, g.label || "", 9));
    });
    out.push(`<row r="2" ht="20">${cells.join("")}</row>`);
    out.push(`<row r="3" ht="30">${headers.map((h, i) => cell(`${colName(i + 1)}3`, h, i < visibleHeaders.length ? 1 : 0)).join("")}</row>`);
  } else {
    out.push(`<row r="2"><c r="A2" s="5" t="inlineStr"><is><t>${esc(subtitle)}</t></is></c></row>`);
    out.push('<row r="3"/>');
    out.push(`<row r="4" ht="22">${headers.map((h, i) => cell(`${colName(i + 1)}4`, h, i < visibleHeaders.length ? 1 : 0)).join("")}</row>`);
  }
  rows.forEach((r, ri) => {
    const rr = ri + firstDataRow;
    out.push(`<row r="${rr}">`);
    headers.forEach((h, ci) => {
      let v = r[h] ?? "";
      let style = 0;
      if (typeof v === "number" && isMoneyHeader(h)) style = 2;
      if (typeof v === "number" && /KM|EIXOS|DIAS|MOTORISTAS/i.test(h)) style = 3;
      if (typeof v === "number" && (isPercentHeader(h) || /MARGEM\s*LIQUIDA/i.test(h))) style = 8;
      if (String(h).toUpperCase() === "STATUS") style = String(v).toUpperCase() === "VIÁVEL" ? 6 : 7;
      if (String(h).toUpperCase() === "PARECER ATUAL" && v) style = String(v).startsWith("MANTER") ? 6 : String(v).startsWith("RENEGOCIAR") ? 7 : 0;
      const formula = r.__formulas?.[h] || "";
      out.push(cell(`${colName(ci + 1)}${rr}`, v, style, formula));
    });
    out.push('</row>');
  });
  out.push('</sheetData>');

  // OOXML worksheet child order matters to desktop Excel.
  // autoFilter must appear before mergeCells and dataValidations.
  out.push(`<autoFilter ref="A${headerRow}:${visibleMaxCol}${Math.max(headerRow, rows.length + headerRow)}"/>`);
  const merges = [];
  merges.push(`A1:${approvedLayout ? titleMaxCol : visibleMaxCol}1`);
  if (approvedLayout) {
    (spec.groupHeaders || []).forEach((g) => {
      if (g.end > g.start) merges.push(`${colName(g.start)}2:${colName(g.end)}2`);
    });
  } else {
    merges.push(`A2:${visibleMaxCol}2`);
  }
  out.push(`<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`);

  if (Array.isArray(spec.validations) && spec.validations.length) {
    out.push(`<dataValidations count="${spec.validations.length}">`);
    spec.validations.forEach((d) => {
      out.push(`<dataValidation type="list" allowBlank="1" showDropDown="0" showInputMessage="1" showErrorMessage="1" errorStyle="stop" sqref="${esc(d.sqref)}"><formula1>${esc(d.formula1)}</formula1></dataValidation>`);
    });
    out.push('</dataValidations>');
  }

  out.push('</worksheet>');
  return out.join("");
}

function workbookXml(sheets) {
  const definedNames = [];
  sheets.forEach((sheet) => {
    (sheet.definedNames || []).forEach((d) => {
      const sheetName = String(sheet.name || "").replace(/'/g, "''");
      definedNames.push(`<definedName name="${esc(d.name)}">'${esc(sheetName)}'!${esc(d.ref)}</definedName>`);
    });
  });
  const definedNamesXml = definedNames.length ? `<definedNames>${definedNames.join("")}</definedNames>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i+1}"/>`).join("")}</sheets>${definedNamesXml}<calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>`;
}

function workbookRelsXml(count) {
  const sheets = Array.from({length:count},(_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets}<Relationship Id="rId${count+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
}

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode='R$ #,##0.00'/><numFmt numFmtId="165" formatCode='0.00%'/></numFmts><fonts count="5"><font><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFD8A93B"/><sz val="16"/><name val="Aptos Display"/></font><font><b/><color rgb="FF166534"/><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFB91C1C"/><sz val="10"/><name val="Aptos"/></font></fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF151A22"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD8A93B"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF7F1E5"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FFE5E7EB"/></bottom></border></borders><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0"/><xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0"/><xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>`;

function crc32(bytes) {
  let crc = 0 ^ -1;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}

function u16(n) { return [n & 255, (n >>> 8) & 255]; }
function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
function utf8(s) { return new TextEncoder().encode(s); }

function zipStore(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  files.forEach((f) => {
    const name = utf8(f.name);
    const data = utf8(f.data);
    const crc = crc32(data);
    const local = new Uint8Array([
      ...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name,
    ]);
    chunks.push(local, data);
    central.push(new Uint8Array([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name,
    ]));
    offset += local.length + data.length;
  });
  const centralSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length),
    ...u32(centralSize), ...u32(offset), ...u16(0),
  ]);
  const all = [...chunks, ...central, end];
  const total = all.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  all.forEach((c) => { out.set(c, pos); pos += c.length; });
  return out;
}

function buildXlsx({ sheets }) {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const files = [
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rootRels },
    { name: "xl/workbook.xml", data: workbookXml(sheets) },
    { name: "xl/_rels/workbook.xml.rels", data: workbookRelsXml(sheets.length) },
    { name: "xl/styles.xml", data: stylesXml },
    ...sheets.map((s,i)=>({ name:`xl/worksheets/sheet${i+1}.xml`, data: sheetXml(s) })),
  ];
  return zipStore(files);
}

function downloadXlsx(filename, spec) {
  const bytes = buildXlsx(spec);
  const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Ficha de levantamento da base de custos: mesma lista de itens serve para
// impressão (PDF), planilha Excel para baixar e importação de volta.

const CAMPOS_VEICULO = [
  ["valorVeiculo", "Valor do veículo (cavalo)", "R$"],
  ["valorCarroceria", "Valor da carroceria / implemento", "R$"],
  ["salarioMotorista", "Salário do motorista", "R$/mês"],
  ["mediaConsumo", "Consumo médio", "km/l"],
  ["pneuCavalo", "Preço do pneu (cavalo)", "R$"],
  ["pneuCarreta", "Preço do pneu (carreta)", "R$"],
  ["recape", "Preço do recape", "R$"],
  ["vidaPneuKm", "Vida útil do pneu", "km"],
  ["litrosOleo", "Litros de óleo por troca", "litros"],
  ["rastreadorMes", "Rastreador", "R$/mês"],
  ["ipvaPct", "IPVA", "%"],
];

const PARAMS = [
  ["Combustível e viagem", "DIESEL", "Preço do diesel", "R$/litro"],
  ["Combustível e viagem", "OLEO_LITRO", "Preço do óleo", "R$/litro"],
  ["Combustível e viagem", "ALMOCO", "Almoço do motorista", "R$"],
  ["Combustível e viagem", "JANTAR", "Jantar do motorista", "R$"],
  ["Combustível e viagem", "PERNOITE", "Pernoite", "R$"],
  ["Combustível e viagem", "LAVAGEM_VALOR", "Lavagem do veículo", "R$"],
  ["Financeiro", "MARGEM_MINIMA_PCT", "Margem mínima desejada", "%"],
  ["Financeiro", "SELIC_ANUAL_PCT", "Taxa Selic anual", "%"],
];

const igual = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 1e-9;

function linhasFicha({ vehicles = [], params = {}, adminConfig = {} }, ref) {
  const linhas = [];
  const origem = (atual, referencia) => (referencia === undefined ? "empresa" : igual(atual, referencia) ? "médio" : "empresa");

  for (const [grupo, chave, item, unidade] of PARAMS) {
    linhas.push({ chave: "PARAM:" + chave, grupo, item, unidade, valor: Number(params[chave] || 0), origem: origem(params[chave], ref.params[chave]) });
  }

  linhas.push({
    chave: "ADMIN:FATURAMENTO", grupo: "Despesas administrativas", item: "Faturamento médio", unidade: "R$",
    valor: Number(adminConfig.faturamentoBase || 0), origem: origem(adminConfig.faturamentoBase, ref.adminConfig.faturamentoBase),
  });
  (adminConfig.despesas || []).forEach((d, i) => {
    const r = (ref.adminConfig.despesas || [])[i];
    linhas.push({
      chave: "DESP:" + i, grupo: "Despesas administrativas",
      item: String(d.descricao || "Despesa " + (i + 1)).replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()),
      unidade: "R$", valor: Number(d.valor || 0),
      origem: r && r.descricao === d.descricao ? origem(d.valor, r.valor) : "empresa",
    });
  });

  const ignorados = adminConfig?._base?.veiculosNaoUsados || [];
  for (const v of vehicles) {
    if (ignorados.includes(v.codigo)) continue;
    const r = ref.vehicles.find((x) => x.codigo === v.codigo);
    for (const [campo, item, unidade] of CAMPOS_VEICULO) {
      if (campo === "pneuCarreta" && !Number(v.pneusCarreta || 0)) continue;
      linhas.push({
        chave: `VEIC:${v.codigo}:${campo}`, grupo: v.tipo || v.codigo, item, unidade,
        valor: Number(v[campo] || 0), origem: r ? origem(v[campo], r[campo]) : "empresa",
      });
    }
  }
  return linhas;
}

function agruparFicha(linhas) {
  const grupos = [];
  for (const l of linhas) {
    let g = grupos.find((x) => x.nome === l.grupo);
    if (!g) grupos.push((g = { nome: l.grupo, linhas: [] }));
    g.linhas.push(l);
  }
  return grupos;
}

// Converte "R$ 3.500,00", "6,89", "1.62", 2.5 em número. Retorna null se vazio, NaN se inválido.
function numeroDaPlanilha(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  let s = String(v).trim();
  if (!s) return null;
  s = s.replace(/R\$|%|\s/gi, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

// Compara as linhas lidas da planilha com a base atual.
// Retorna { mudancas: [{chave, item, grupo, unidade, de, para}], erros: [texto], ignorados: n }
function compararImportacao(linhasLidas, linhasAtuais) {
  const atual = new Map(linhasAtuais.map((l) => [l.chave, l]));
  const mudancas = [];
  const erros = [];
  let ignorados = 0;
  for (const r of linhasLidas) {
    const base = atual.get(String(r.chave || "").trim());
    if (!base) continue;
    const n = numeroDaPlanilha(r.valor);
    if (n === null) { ignorados += 1; continue; }
    if (Number.isNaN(n) || n < 0) {
      erros.push(`Linha ${r.linha}: "${base.grupo} · ${base.item}" está como "${r.valor}". Use só número, ex.: 2,5`);
      continue;
    }
    if (!igual(n, base.valor)) mudancas.push({ chave: base.chave, item: base.item, grupo: base.grupo, unidade: base.unidade, de: base.valor, para: n });
  }
  return { mudancas, erros, ignorados };
}

// Aplica as mudanças aprovadas. Não salva: o usuário confirma com "Salvar Base".
function aplicarMudancas({ vehicles, params, adminConfig }, mudancas) {
  const v2 = vehicles.map((v) => ({ ...v }));
  const p2 = { ...params };
  const a2 = { ...adminConfig, despesas: (adminConfig.despesas || []).map((d) => ({ ...d })) };
  for (const m of mudancas) {
    const [tipo, a, b] = m.chave.split(":");
    if (tipo === "PARAM") p2[a] = m.para;
    else if (tipo === "ADMIN" && a === "FATURAMENTO") a2.faturamentoBase = m.para;
    else if (tipo === "DESP" && a2.despesas[Number(a)]) a2.despesas[Number(a)].valor = m.para;
    else if (tipo === "VEIC") { const v = v2.find((x) => x.codigo === a); if (v) v[b] = m.para; }
  }
  return { vehicles: v2, params: p2, adminConfig: a2 };
}

const FICHA_HEADERS = ["GRUPO", "ITEM", "UNIDADE", "ATUAL NO SISTEMA", "ORIGEM", "SEU NÚMERO"];

function fichaXlsxSpec(linhas, empresa) {
  return {
    sheets: [{
      name: "FICHA DE CUSTOS",
      title: "RAGAGI PRO · FICHA DE LEVANTAMENTO DE CUSTOS",
      subtitle: `${empresa || "Sua empresa"} · Preencha só a coluna SEU NÚMERO. Deixe em branco o que não quer mudar e envie de volta no app RAGAGI PRO › Perfil › Meus custos › Enviar planilha preenchida.`,
      headers: FICHA_HEADERS,
      hiddenHeaders: ["CHAVE"],
      columnWidths: [30, 36, 11, 18, 11, 18],
      rows: linhas.map((l) => ({
        GRUPO: l.grupo, ITEM: l.item, UNIDADE: l.unidade, "ATUAL NO SISTEMA": l.valor,
        ORIGEM: l.origem === "médio" ? "preço médio" : "empresa", "SEU NÚMERO": "", CHAVE: l.chave,
      })),
    }],
  };
}


  // ================= Tela "Meus custos" =================
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m]));
  const fmtV = (n, unidade) => {
    const v = Number(n || 0);
    if (/^R\$/.test(unidade || "")) return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    return v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + (unidade ? " " + unidade : "");
  };
  let info = null, previa = null, estado = "", ocupado = false;

  async function api(corpo) {
    const r = await fetch("/api/pro", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(corpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.error || "Não foi possível concluir agora.");
    return d;
  }
  function raiz() {
    let el = document.getElementById("qraCustos");
    if (!el) { el = document.createElement("div"); el.id = "qraCustos"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Meus custos"); document.body.appendChild(el); }
    return el;
  }
  function linhasAtuais() { return info ? linhasFicha(info.atual, info.base) : []; }
  function empresa() { try { const p = jget(LS.perfil, {}); return p.empresa || ""; } catch (_) { return ""; } }

  function corpoHTML() {
    if (!info) return `<p class="proStatus">${h(estado || "Carregando seus custos...")}</p>`;
    if (previa) {
      const lista = previa.mudancas.map((m) => `<div class="cusMud"><small>${h(m.grupo)}</small><b>${h(m.item)}</b><span>${h(fmtV(m.de, m.unidade))} → <strong>${h(fmtV(m.para, m.unidade))}</strong></span></div>`).join("");
      return `<div class="proSecao cusTopo">Prévia da planilha · ${h(previa.arquivo)}</div>
        ${previa.erros.length ? `<div class="proAviso bad">${previa.erros.map(h).join("<br>")}</div>` : ""}
        ${previa.mudancas.length ? `<p class="proStatus">${previa.mudancas.length} valor(es) vão mudar. Confira e toque em <b>Aplicar</b>.</p>${lista}` : `<div class="proAviso">Nenhum valor diferente foi encontrado. Preencha a coluna <b>SEU NÚMERO</b> só nos itens que quer mudar.</div>`}`;
    }
    const emUso = info.emUso;
    const dt = info.atualizadoEm ? new Date(info.atualizadoEm).toLocaleDateString("pt-BR") : "";
    const grupos = agruparFicha(linhasAtuais()).map((g) => `<details class="cusGrupo"><summary>${h(g.nome)} <small>${g.linhas.length} itens</small></summary>${g.linhas.map((l) => `<div class="cusLinha"><span>${h(l.item)}</span><b>${h(fmtV(l.valor, l.unidade))}</b>${l.origem === "empresa" ? `<i>empresa</i>` : ""}</div>`).join("")}</details>`).join("");
    return `<div class="cusBase ${emUso ? "empresa" : ""}"><small>BASE EM USO NOS CÁLCULOS</small><b>${emUso ? "Custos da sua empresa" : "Preço médio de mercado"}</b>
        <span>${emUso ? `Planilha ${h(info.arquivo || "")}${dt ? " · atualizada em " + dt : ""}` : "Valores médios do setor, calibrados pela RAGAGI."}</span></div>
      ${!info.assinante ? `<div class="proAviso">Você pode baixar a planilha e ver os valores. Para os cálculos usarem os <b>custos da sua empresa</b>, assine o RAGAGI PRO.</div>` : ""}
      ${info.temCustos && !info.assinante ? `<div class="proAviso">Sua planilha está guardada e volta a valer assim que a assinatura estiver ativa.</div>` : ""}
      <div class="proSecao">Como atualizar</div>
      <ol class="cusPassos"><li>Toque em <b>Baixar planilha</b> e mande para quem tem os números (financeiro, manutenção).</li><li>Preencha só a coluna <b>SEU NÚMERO</b>. Deixe em branco o que não muda.</li><li>Volte aqui e toque em <b>Enviar planilha preenchida</b>.</li></ol>
      <button type="button" class="btn sec cusBtn" id="cusBaixar">⬇ BAIXAR PLANILHA (EXCEL)</button>
      <button type="button" class="btn cusBtn" id="cusEnviar"${info.assinante ? "" : " disabled"}>⬆ ENVIAR PLANILHA PREENCHIDA</button>
      <input type="file" id="cusArquivo" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
      ${info.temCustos ? `<button type="button" class="btn sec cusBtn" id="cusLimpar">↺ VOLTAR AO PREÇO MÉDIO</button>` : ""}
      <p class="proStatus" id="cusStatus">${h(estado)}</p>
      <div class="proSecao">Valores atuais</div>${grupos}`;
  }

  function render() {
    const el = raiz();
    el.innerHTML = `<div class="proTopo"><button type="button" class="proVoltar" aria-label="${previa ? "Voltar" : "Fechar"}">${previa ? "←" : "×"}</button><div><span>RAGAGI PRO</span><h3>Meus custos</h3></div></div>
      <div class="proBarra"><i style="width:100%"></i></div>
      <div class="proCorpo">${corpoHTML()}</div>
      ${previa ? `<div class="proRodape"><button type="button" class="btn sec" id="cusCancelar">CANCELAR</button>${previa.mudancas.length && !previa.erros.length ? `<button type="button" class="btn" id="cusAplicar">APLICAR ${previa.mudancas.length} MUDANÇA(S)</button>` : ""}</div>` : ""}`;
    el.classList.add("on");
    document.body.classList.add("qraProAberto");
    ligar(el);
  }
  function status(t) { estado = t || ""; const p = document.getElementById("cusStatus"); if (p) p.textContent = estado; }

  async function carregar() {
    info = null; render();
    try { info = await api({ acao: "custos_base" }); estado = ""; }
    catch (e) { estado = e.message; }
    render();
  }

  async function baixar() {
    const spec = fichaXlsxSpec(linhasAtuais(), empresa());
    const nome = "FICHA_DE_CUSTOS_RAGAGI_PRO.xlsx";
    try {
      const bytes = buildXlsx(spec);
      const tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      const file = new File([bytes], nome, { type: tipo });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Ficha de custos RAGAGI PRO", text: "Preencha a coluna SEU NÚMERO e me devolva a planilha." });
        status("Planilha pronta. Depois de preenchida, envie aqui.");
        return;
      }
    } catch (e) { if (e && e.name === "AbortError") return; }
    downloadXlsx(nome, spec);
    status("Planilha baixada. Ela está na pasta Downloads do celular.");
  }

  function base64(buffer) {
    const bytes = new Uint8Array(buffer); let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function enviar(file) {
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) { status("Envie o arquivo .xlsx (o mesmo baixado pelo botão Baixar planilha)."); return; }
    status("Lendo a planilha...");
    try {
      const d = await api({ acao: "custos_ler", fileBase64: base64(await file.arrayBuffer()) });
      const r = compararImportacao(d.linhas || [], linhasAtuais());
      previa = { ...r, arquivo: file.name }; estado = ""; render();
    } catch (e) { status(e.message); }
  }
  async function aplicar() {
    if (ocupado || !previa) return; ocupado = true;
    try {
      const novo = aplicarMudancas(info.atual, previa.mudancas);
      const custos = {
        params: novo.params,
        vehicles: novo.vehicles.map((v) => { const o = { codigo: v.codigo }; for (const [c] of CAMPOS_VEICULO) if (typeof v[c] === "number") o[c] = v[c]; return o; }),
        adminConfig: { faturamentoBase: novo.adminConfig.faturamentoBase, despesas: (novo.adminConfig.despesas || []).map((x) => ({ descricao: x.descricao, valor: Number(x.valor || 0) })) },
      };
      await api({ acao: "custos_salvar", custos, arquivo: previa.arquivo });
      previa = null; estado = "Pronto! Os cálculos agora usam os custos da sua empresa.";
      info = await api({ acao: "custos_base" }); render();
    } catch (e) { alert(e.message); }
    ocupado = false;
  }
  async function limpar() {
    if (!confirm("Voltar a calcular com o preço médio de mercado? Sua planilha enviada será apagada.")) return;
    try { await api({ acao: "custos_limpar" }); estado = "Os cálculos voltaram a usar o preço médio de mercado."; info = await api({ acao: "custos_base" }); render(); }
    catch (e) { status(e.message); }
  }

  function ligar(el) {
    el.querySelector(".proVoltar").onclick = () => { if (previa) { previa = null; render(); } else fechar(); };
    const q = (id) => el.querySelector("#" + id);
    if (q("cusBaixar")) q("cusBaixar").onclick = baixar;
    if (q("cusEnviar")) q("cusEnviar").onclick = () => q("cusArquivo").click();
    if (q("cusArquivo")) q("cusArquivo").onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; enviar(f); };
    if (q("cusLimpar")) q("cusLimpar").onclick = limpar;
    if (q("cusCancelar")) q("cusCancelar").onclick = () => { previa = null; render(); };
    if (q("cusAplicar")) q("cusAplicar").onclick = aplicar;
  }
  function fechar() {
    const el = document.getElementById("qraCustos"); if (el) el.classList.remove("on");
    if (!document.querySelector("#qraPro.on")) document.body.classList.remove("qraProAberto");
  }

  window.qraCustos = { abrir() { previa = null; estado = ""; carregar(); }, fechar };

})();
