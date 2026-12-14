import { buildingOf, buildingsOf, onBuilding, quantitySections } from './buildings';
import type { ActivityEvent } from './activity';
import type { Workbook, Worksheet } from 'exceljs';
import { FINISH_ROLES, type Measurement, type Project, type TakeoffType } from './model';
import { contributions, measurementVars, primaryOf, primaryUnit, sheetRepeat, typeTotals } from './quantities';

/*
 * The workbook follows the estimator's by-division takeoff layout (the same one the bid
 * workbooks are built in): a Cover, a Bid Summary linked to one tab per division, then
 * Assumptions, Pricing Sources and an Action List. Each division tab has the columns
 *   A Mark | B Item | C Description / basis | D Dwg | E Spec | F Measured qty | G Unit |
 *   H Height | I Qty for pricing | J Unit | K Material $/unit | L Labour $/unit |
 *   M Unit rate $ | N Incl? | O Amount $ | P Notes
 * with I = F × H when a height is given (a wall's length priced as its area), M = K + L,
 * O = I × M × N. GRP rows total a subtrade package; the SUBTOTAL skips them. Rows set to
 * Incl? = 0 belong in the REFERENCE BLOCK below the subtotal. Yellow cells are inputs.
 * Everything is in the project's own units: M, M2, M3 in a metric project, LF, SF, CF in an
 * imperial one.
 */

const COLOR = {
  title: 'FF1F4E79',
  header: 'FFD9E1F2',
  group: 'FFDDEBF7',
  groupText: 'FF1F3864',
  subtotal: 'FFF2F2F2',
  total: 'FF92D050',
  totalRow: 'FFE2EFDA',
  reference: 'FFFCE4EC',
  input: 'FFFFF2CC',
  white: 'FFFFFFFF',
};
const QTY = '#,##0.00';
const MONEY = '#,##0.00;[Red](#,##0.00)';
const PCT = '0.0%';

const solid = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });

const divisionColumns = (units: Project['units']): [string, number][] => [
  ['Mark', 8],
  ['Item', 42],
  ['Description / basis', 36],
  ['Dwg', 9],
  ['Spec', 10],
  ['Measured qty', 12],
  ['Unit', 7],
  [units === 'metric' ? 'Height (m)' : 'Height (ft)', 9],
  ['Qty for pricing', 13],
  ['Unit', 7],
  ['Material $/unit', 13],
  ['Labour $/unit', 13],
  ['Unit rate $', 12],
  ['Incl?', 7],
  ['Amount $', 15],
  ['Notes', 50],
];

/** Excel sheet names: at most 31 characters, none of []:*?/\, unique in the book. */
function sheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[[\]:*?/\\]/g, '-').slice(0, 31).trim() || 'Sheet';
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base.slice(0, 28)} ${i}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

const quoteSheet = (name: string) => `'${name.replace(/'/g, "''")}'`;

const divisionTitle = (division: string) => {
  const m = /^([\d-]+)\s+(.*)$/.exec(division);
  return m ? `${m[1]} - ${m[2].toUpperCase()}` : division.toUpperCase();
};

/** A linear type priced as wall area (its height matters) when its assembly uses A or H. */
const pricedByHeight = (t: TakeoffType) => t.kind === 'linear' && t.items.some((i) => /\b(A|H|Area|Height)\b/.test(i.formula));

/** The measured unit as the bid workbook writes it, in the project's units. */
export const unitLabel = (t: TakeoffType, project: Project) =>
  t.kind === 'count' ? 'EA' : project.units === 'metric' ? (t.kind === 'area' ? 'M2' : 'M') : t.kind === 'area' ? 'SF' : 'LF';

const markOf = (name: string) => {
  const head = name.split(' – ')[0].trim();
  return head !== name.trim() ? head : '';
};

interface Row {
  type: TakeoffType;
  sheetName: string;
  inst: number;
  qty: number;
  unscaled: number;
}

/** One row per takeoff type and drawing sheet, in sheet order. Rooms count toward their finish types. */
function measuredRows(project: Project): Map<string, Row[]> {
  const byType = new Map<string, Row[]>();
  const all = contributions(project);
  for (const sheet of project.sheets) {
    const onSheet = new Map<string, typeof all>();
    for (const c of all) {
      if (c.sheet.id !== sheet.id) continue;
      const list = onSheet.get(c.type.id);
      if (list) list.push(c);
      else onSheet.set(c.type.id, [c]);
    }
    for (const type of project.types) {
      const cs = onSheet.get(type.id);
      if (!cs) continue;
      let qty = 0;
      let unscaled = 0;
      for (const c of cs) {
        if (c.vars) qty += primaryOf(type.kind, c.vars);
        else unscaled++;
      }
      const k = sheetRepeat(sheet);
      const row = { type, sheetName: k > 1 ? `${sheet.name} ×${k}` : sheet.name, inst: cs.length * k, qty, unscaled };
      const list = byType.get(type.id);
      if (list) list.push(row);
      else byType.set(type.id, [row]);
    }
  }
  return byType;
}

function writeTitle(ws: Worksheet, title: string, lines: string[]) {
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true, size: 13 };
  lines.forEach((line, i) => {
    ws.getCell(`A${i + 2}`).value = line;
    ws.getCell(`A${i + 2}`).font = { italic: true, size: 9 };
  });
}

const fillRow = (ws: Worksheet, r: number, from: number, to: number, argb: string, bold = false) => {
  for (let c = from; c <= to; c++) {
    const cell = ws.getRow(r).getCell(c);
    cell.fill = solid(argb);
    if (bold) cell.font = { bold: true };
  }
};

/** The formulas of one priced row, as the bid workbook writes them (row r). */
function rowFormulas(r: number, units: Project['units']) {
  return {
    I: { formula: `IF(H${r}="",F${r},F${r}*H${r})` },
    // A height turns a length into an area: M into M2, LF into SF.
    J: { formula: units === 'metric' ? `IF(H${r}="",G${r},IF(UPPER(G${r})="M","M2",G${r}))` : `IF(H${r}="",G${r},IF(UPPER(G${r})="LF","SF",G${r}))` },
    M: { formula: `N(K${r})+N(L${r})` },
    O: { formula: `I${r}*M${r}*N${r}` },
  };
}

const ONE_LINE = (t: TakeoffType) => [t.assemblyTitle, t.description].map((x) => x?.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');

/** Writes a division tab; returns the row of its subtotal (column O). */
function writeDivision(ws: Worksheet, division: string, types: TakeoffType[], rows: Map<string, Row[]>, project: Project): number {
  const cols = divisionColumns(project.units);
  writeTitle(ws, divisionTitle(division), []);
  ws.getCell('A2').value =
    'Yellow cells are inputs (Height, Material, Labour, Incl?). GRP rows total a subtrade package: when the sub’s price lands, set its rows to Incl? = 0, move them to the reference block and add the sub as one row in the group. Supply-only quotes go in the Material column, never replace the row.';
  ws.getCell('A2').alignment = { wrapText: true, vertical: 'top' };
  ws.mergeCells('A2:P2');
  ws.getRow(2).height = 30;
  ws.getCell('A3').value = `${project.name} · quantities from Takeoff AI, ${new Date().toISOString().slice(0, 10)} · ${project.units === 'metric' ? 'metric (M, M2, EA)' : 'imperial (LF, SF, EA)'}`;
  ws.getCell('A3').font = { italic: true, size: 9 };
  ws.columns = cols.map(([, width]) => ({ width }));
  const header = ws.getRow(4);
  header.values = cols.map(([name]) => name);
  fillRow(ws, 4, 1, 16, COLOR.header, true);
  header.alignment = { wrapText: true, vertical: 'middle' };
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 4 }];

  let r = 5;
  const writeItem = (row: Row) => {
    const t = row.type;
    const height = pricedByHeight(t) && t.height > 0 ? t.height : null;
    const notes = [
      `Takeoff AI: ${row.inst} takeoff${row.inst === 1 ? '' : 's'}`,
      row.unscaled ? `${row.unscaled} on this sheet have no scale and are not counted` : '',
      t.package ? '' : 'no subtrade package set',
    ]
      .filter(Boolean)
      .join('; ');
    const cells: Record<string, unknown> = {
      A: markOf(t.name),
      B: t.name,
      C: ONE_LINE(t),
      D: row.sheetName,
      E: '',
      F: row.qty,
      G: unitLabel(t, project),
      H: height,
      K: null,
      L: null,
      N: 1,
      P: notes,
      ...rowFormulas(r, project.units),
    };
    for (const [col, value] of Object.entries(cells)) ws.getCell(`${col}${r}`).value = value as never;
    for (const col of ['F', 'I']) ws.getCell(`${col}${r}`).numFmt = QTY;
    for (const col of ['K', 'L', 'M', 'O']) ws.getCell(`${col}${r}`).numFmt = MONEY;
    for (const col of ['H', 'K', 'L', 'N']) ws.getCell(`${col}${r}`).fill = solid(COLOR.input);
    r++;
  };

  // Types without a package first, then one GROUP per subtrade package.
  const loose = types.filter((t) => !t.package);
  const packages = [...new Set(types.map((t) => t.package).filter((p): p is string => !!p))].sort();
  for (const t of loose) (rows.get(t.id) ?? []).forEach(writeItem);
  for (const pkg of packages) {
    const members = types.filter((t) => t.package === pkg).flatMap((t) => rows.get(t.id) ?? []);
    if (!members.length) continue;
    const g = r++;
    members.forEach(writeItem);
    ws.getCell(`A${g}`).value = 'GRP';
    ws.getCell(`B${g}`).value = `GROUP - ${pkg}`;
    ws.getCell(`N${g}`).value = 'GRP';
    ws.getCell(`O${g}`).value = { formula: `SUM(O${g + 1}:O${r - 1})` };
    ws.getCell(`O${g}`).numFmt = MONEY;
    ws.getCell(`P${g}`).value = 'Group total of the rows below.';
    fillRow(ws, g, 1, 16, COLOR.group, true);
  }

  const last = Math.max(5, r - 1);
  const sub = r + 1;
  ws.getCell(`B${sub}`).value = 'SUBTOTAL';
  ws.getCell(`O${sub}`).value = { formula: `SUMIF(A5:A${last},"<>GRP",O5:O${last})` };
  ws.getCell(`O${sub}`).numFmt = MONEY;
  fillRow(ws, sub, 1, 16, COLOR.subtotal, true);

  // The reference block: rows taken out of the price (Incl? = 0) are moved here, so the decision stays visible.
  const rr = sub + 2;
  ws.getCell(`A${rr}`).value = 'REFERENCE BLOCK - excluded / superseded rows (Incl? = 0). Kept so the decision stays visible.';
  ws.getCell(`A${rr}`).font = { bold: true };
  ws.getCell(`B${rr + 1}`).value = 'Reference block value if it were included (not in bid)';
  ws.getCell(`O${rr + 1}`).value = 0;
  ws.getCell(`O${rr + 1}`).numFmt = MONEY;
  return sub;
}

/** A list sheet (Assumptions, Pricing Sources, Action List): numbered lines under a title. */
function writeList(ws: Worksheet, title: string, lines: string[]) {
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true };
  ws.getColumn(1).width = 140;
  lines.forEach((line, i) => {
    const cell = ws.getCell(`A${i + 3}`);
    cell.value = `${i + 1}. ${line}`;
    cell.alignment = { wrapText: true };
  });
}

/** Builds the workbook; separate from the Blob step so it can be tested in Node. */
export async function buildWorkbook(project: Project, activity: ActivityEvent[] = [], roomOf?: (m: Measurement) => string | null): Promise<Workbook> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;
  const used = new Set<string>();
  const rows = measuredRows(project);

  const cover = wb.addWorksheet(sheetName('Cover', used));
  const summary = wb.addWorksheet(sheetName('Bid Summary', used));

  // Divisions in estimate order; types with no division go to "Unassigned".
  const divisions = new Map<string, TakeoffType[]>();
  for (const t of project.types) {
    if (!rows.has(t.id)) continue;
    const d = t.division?.trim() || 'Unassigned';
    divisions.set(d, [...(divisions.get(d) ?? []), t]);
  }
  const ordered = [...divisions.keys()].sort((a, b) =>
    a === 'Unassigned' ? 1 : b === 'Unassigned' ? -1 : a.localeCompare(b, undefined, { numeric: true }),
  );
  const subtotals: { division: string; ref: string; types: number }[] = [];
  for (const division of ordered) {
    const ws = wb.addWorksheet(sheetName(division, used));
    const totalRow = writeDivision(ws, division, divisions.get(division)!, rows, project);
    subtotals.push({ division, ref: `${quoteSheet(ws.name)}!O${totalRow}`, types: divisions.get(division)!.length });
  }

  // Cover: the job's particulars, for the estimator to fill in.
  const today = new Date().toISOString().slice(0, 10);
  cover.getCell('A1').value = 'Takeoff by Division';
  cover.getCell('A1').font = { bold: true, size: 14 };
  const coverRows: [string, string][] = [
    ['Project', project.name],
    ['Bid no.', ''],
    ['Owner', ''],
    ['Location', ''],
    ['Closing', ''],
    [project.units === 'metric' ? 'GFA (m2)' : 'GFA (SF)', ''],
    ['Estimator', ''],
    ['Date', today],
    ['Units', project.units === 'metric' ? 'Metric: M, M2, M3, EA' : 'Imperial: LF, SF, CF, EA'],
    ['Basis', 'Quantities measured in Takeoff AI from the drawings. CAD, HST extra. Rates to be entered. See Assumptions and Action List.'],
  ];
  coverRows.forEach(([k, v], i) => {
    cover.getCell(`A${i + 3}`).value = k;
    cover.getCell(`A${i + 3}`).font = { bold: true };
    cover.getCell(`B${i + 3}`).value = v;
  });
  cover.getColumn(1).width = 14;
  cover.getColumn(2).width = 90;

  writeTitle(summary, 'Bid Summary', []);
  summary.getCell('A2').value =
    'Cost = division tab subtotal. Markup = yellow, per division. Total = Cost x (1 + Markup). Cash allowances are added AFTER markup. HST extra, not shown. Bonds and general conditions are in Div 01.';
  summary.getCell('A2').alignment = { wrapText: true, vertical: 'top' };
  summary.mergeCells('A2:F2');
  summary.getRow(2).height = 30;
  summary.columns = [{ width: 52 }, { width: 16 }, { width: 9 }, { width: 15 }, { width: 16 }, { width: 70 }];
  summary.getRow(4).values = ['Division', 'Cost $', 'Markup', 'Markup $', 'Total $', 'Comment'];
  fillRow(summary, 4, 1, 6, COLOR.header, true);
  summary.views = [{ state: 'frozen', ySplit: 4 }];
  const money = (r: number) => ['B', 'D', 'E'].forEach((c) => (summary.getCell(`${c}${r}`).numFmt = MONEY));
  let r = 5;
  for (const { division, ref, types } of subtotals) {
    summary.getCell(`A${r}`).value = divisionTitle(division);
    summary.getCell(`B${r}`).value = { formula: ref };
    summary.getCell(`C${r}`).value = 0.2;
    summary.getCell(`C${r}`).fill = solid(COLOR.input);
    summary.getCell(`C${r}`).numFmt = PCT;
    summary.getCell(`D${r}`).value = { formula: `E${r}-B${r}` };
    summary.getCell(`E${r}`).value = { formula: `B${r}*(1+C${r})` };
    summary.getCell(`F${r}`).value = `${types} takeoff type${types === 1 ? '' : 's'} from Takeoff AI`;
    money(r);
    r++;
  }
  const st = r;
  const d1 = Math.max(5, st - 1);
  summary.getCell(`A${st}`).value = 'Construction subtotal (markup included)';
  summary.getCell(`B${st}`).value = subtotals.length ? { formula: `SUM(B5:B${d1})` } : 0;
  summary.getCell(`C${st}`).value = { formula: `IF(B${st}=0,0,E${st}/B${st}-1)` };
  summary.getCell(`C${st}`).numFmt = PCT;
  summary.getCell(`D${st}`).value = subtotals.length ? { formula: `SUM(D5:D${d1})` } : 0;
  summary.getCell(`E${st}`).value = subtotals.length ? { formula: `SUM(E5:E${d1})` } : 0;
  money(st);
  fillRow(summary, st, 1, 6, COLOR.subtotal, true);

  r = st + 2;
  summary.getCell(`A${r}`).value = 'CASH ALLOWANCES - carried AFTER markup at face value unless a markup is set';
  summary.getCell(`A${r}`).font = { bold: true };
  r++;
  // No allowances yet: the tender's table goes in above this line (insert rows).
  const at = r;
  summary.getCell(`A${at}`).value = 'Total cash allowances';
  summary.getCell(`B${at}`).value = 0;
  summary.getCell(`D${at}`).value = { formula: `E${at}-B${at}` };
  summary.getCell(`E${at}`).value = 0;
  money(at);
  fillRow(summary, at, 1, 6, COLOR.subtotal);
  const ct = at + 1;
  summary.getCell(`A${ct}`).value = 'Contingencies stipulated by the tender documents';
  summary.getCell(`B${ct}`).value = 0;
  summary.getCell(`C${ct}`).value = 0;
  summary.getCell(`C${ct}`).numFmt = PCT;
  summary.getCell(`D${ct}`).value = { formula: `E${ct}-B${ct}` };
  summary.getCell(`E${ct}`).value = { formula: `B${ct}*(1+C${ct})` };
  money(ct);
  const tb = ct + 2;
  summary.getCell(`A${tb}`).value = 'TOTAL BASE BID (excl. HST)';
  summary.getCell(`D${tb}`).value = { formula: `D${st}+D${at}+D${ct}` };
  summary.getCell(`E${tb}`).value = { formula: `E${st}+E${at}+E${ct}` };
  money(tb);
  fillRow(summary, tb, 1, 6, COLOR.totalRow, true);
  summary.getCell(`E${tb}`).fill = solid(COLOR.total);

  // Assumptions, Pricing Sources and Action List, as the bid workbook has them.
  const unscaledSheets = project.sheets.filter((x) => !x.metersPerPoint && project.measurements.some((m) => m.sheetId === x.id)).map((x) => x.name);
  const repeated = project.sheets.filter((x) => sheetRepeat(x) > 1).map((x) => `${x.name} ×${sheetRepeat(x)}`);
  const heightTypes = project.types.filter((t) => rows.has(t.id) && pricedByHeight(t) && t.height > 0);
  const lu = project.units === 'metric' ? 'm' : 'ft';
  writeList(wb.addWorksheet(sheetName('Assumptions', used)), 'Assumptions', [
    `Quantities are measured in Takeoff AI from the drawing set, in ${project.units} units (${project.units === 'metric' ? 'M, M2, EA' : 'LF, SF, EA'}).`,
    'Measured qty (column F) is as drawn on each sheet, times the sheet’s repeat count for typical floors.',
    ...(heightTypes.length
      ? [`Linear types priced by area use their type height (column H): ${heightTypes.map((t) => `${t.name} ${t.height} ${lu}`).join('; ')}.`]
      : []),
    ...(repeated.length ? [`Typical floors counted more than once: ${repeated.join(', ')}.`] : []),
  ]);
  writeList(wb.addWorksheet(sheetName('Pricing Sources', used)), 'Pricing Sources', []);
  const unassigned = project.types.filter((t) => rows.has(t.id) && !t.division?.trim()).map((t) => t.name);
  const formulaErrors = typeTotals(project).flatMap((tt) => (tt.vars.N ? tt.items.filter((i) => i.error).map((i) => `${tt.type.name}: ${i.name}`) : []));
  writeList(wb.addWorksheet(sheetName('Action List', used)), 'Action List', [
    'Enter material and labour rates (or a sub’s price per GRP group) on each division tab; set markups on the Bid Summary.',
    ...(unscaledSheets.length ? [`Takeoffs on sheets with no scale are not counted: ${unscaledSheets.join(', ')}. Set their scale and export again.`] : []),
    ...(unassigned.length ? [`Types with no division (on the Unassigned tab): ${unassigned.join(', ')}.`] : []),
    ...(formulaErrors.length ? [`Assembly formulas with errors (Assembly Materials tab): ${formulaErrors.join('; ')}.`] : []),
  ]);

  // Material breakdown from each type's assembly.
  const materials = wb.addWorksheet(sheetName('Assembly Materials', used));
  materials.columns = [
    { header: 'Division', key: 'division', width: 28 },
    { header: 'Package', key: 'pkg', width: 24 },
    { header: 'Takeoff type', key: 'type', width: 50 },
    { header: 'Item', key: 'item', width: 44 },
    { header: 'Quantity', key: 'qty', width: 14, style: { numFmt: '#,##0.00' } },
    { header: 'Unit', key: 'unit', width: 8 },
    { header: 'Formula', key: 'formula', width: 30 },
  ];
  for (const tt of typeTotals(project)) {
    if (tt.vars.N === 0) continue;
    for (const it of tt.items) {
      materials.addRow({
        division: tt.type.division ?? '',
        pkg: tt.type.package ?? '',
        type: tt.type.name,
        item: it.name,
        qty: it.value ?? `ERROR: ${it.error}`,
        unit: it.unit,
        formula: it.formula,
      });
    }
  }
  materials.getRow(1).font = { bold: true };
  materials.getRow(1).fill = solid(COLOR.header);
  materials.views = [{ state: 'frozen', ySplit: 1 }];

  // Per building, each division's types and their materials.
  const buildings = buildingsOf(project);
  if (buildings.length > 1) {
    const byBuilding = wb.addWorksheet(sheetName('By File', used));
    byBuilding.columns = [
      { header: 'File', key: 'building', width: 24 },
      { header: 'Division', key: 'division', width: 28 },
      { header: 'Takeoff type', key: 'type', width: 50 },
      { header: 'Item', key: 'item', width: 44 },
      { header: 'Quantity', key: 'qty', width: 14, style: { numFmt: '#,##0.00' } },
      { header: 'Unit', key: 'unit', width: 8 },
    ];
    for (const b of buildings) {
      const sections = quantitySections(onBuilding(project, b), 'division');
      for (const sec of sections)
        for (const tt of sec.totals ?? []) {
          if (tt.vars.N === 0) continue;
          const head = byBuilding.addRow({ building: b, division: sec.title, type: tt.type.name, item: '', qty: tt.primary, unit: tt.unit });
          head.font = { bold: true };
          for (const it of tt.items) byBuilding.addRow({ building: b, division: sec.title, type: tt.type.name, item: it.name, qty: it.value ?? `ERROR: ${it.error}`, unit: it.unit });
        }
    }
    byBuilding.getRow(1).font = { bold: true };
    byBuilding.getRow(1).fill = solid(COLOR.header);
    byBuilding.views = [{ state: 'frozen', ySplit: 1 }];
    byBuilding.autoFilter = { from: 'A1', to: 'F1' };
  }

  // Every measurement, for checking.
  const detail = wb.addWorksheet(sheetName('Measurements', used));
  detail.columns = [
    { header: 'File', key: 'building', width: 24 },
    { header: 'Sheet', key: 'sheet', width: 10 },
    { header: 'Takeoff type', key: 'type', width: 50 },
    { header: 'Name', key: 'label', width: 34 },
    { header: 'Location', key: 'where', width: 26 },
    { header: 'Quantity', key: 'qty', width: 14, style: { numFmt: '#,##0.000' } },
    { header: 'Unit', key: 'unit', width: 8 },
    { header: 'Sheet counts', key: 'times', width: 12 },
    { header: 'Perimeter', key: 'perim', width: 12, style: { numFmt: '#,##0.000' } },
    { header: 'Sheet scale', key: 'scale', width: 16 },
  ];
  const roleLabel = new Map(FINISH_ROLES.map((r) => [r.role, r.label.toLowerCase()]));
  const all = contributions(project);
  for (const s of project.sheets) {
    for (const c of all) {
      if (c.sheet.id !== s.id) continue;
      const { type, vars: v } = c;
      detail.addRow({
        building: buildingOf(project, s),
        sheet: s.name,
        type: type.name,
        label: [c.m.label, c.role ? `(${roleLabel.get(c.role)})` : ''].filter(Boolean).join(' '),
        where: roomOf?.(c.m) ?? '',
        // As drawn, the same as the app shows for the takeoff; a typical floor's count is beside it.
        qty: v ? primaryOf(type.kind, v) / sheetRepeat(s) : 'not scaled',
        unit: primaryUnit(type.kind, project.units),
        times: sheetRepeat(s),
        perim: type.kind === 'area' && v ? v.P / sheetRepeat(s) : null,
        scale: s.scaleLabel ?? '',
      });
    }
  }
  detail.getRow(1).font = { bold: true };
  detail.getRow(1).fill = solid(COLOR.header);
  detail.views = [{ state: 'frozen', ySplit: 1 }];

  // Room finish schedule: every named area with its finishes.
  const typeById = new Map(project.types.map((t) => [t.id, t]));
  const sheetById = new Map(project.sheets.map((x) => [x.id, x]));
  const rooms = project.measurements.filter(
    (m) => typeById.get(m.typeId)?.kind === 'area' && (m.finishes || (m.source !== 'legend' && (m.label || m.source === 'rooms'))),
  );
  if (rooms.length) {
    const ws = wb.addWorksheet(sheetName('Room Finishes', used));
    const area = project.units === 'metric' ? 'm²' : 'SF';
    const len = project.units === 'metric' ? 'm' : 'LF';
    ws.columns = [
      { header: 'Room', key: 'room', width: 40 },
      { header: 'Sheet', key: 'sheet', width: 10 },
      { header: `Area (${area})`, key: 'area', width: 12, style: { numFmt: '#,##0.00' } },
      { header: `Perimeter (${len})`, key: 'perim', width: 14, style: { numFmt: '#,##0.00' } },
      { header: `Doorways (${len})`, key: 'doorways', width: 14, style: { numFmt: '#,##0.00' } },
      ...FINISH_ROLES.map((r) => ({ header: r.label, key: r.role, width: 30 })),
    ];
    const sorted = [...rooms].sort((a, b) => (a.label ?? '').localeCompare(b.label ?? '', undefined, { numeric: true }));
    for (const m of sorted) {
      const sheet = sheetById.get(m.sheetId);
      const type = typeById.get(m.typeId)!;
      const v = sheet ? measurementVars(m, type, sheet, project.units) : null;
      ws.addRow({
        room: m.label ?? '',
        sheet: sheet ? (sheetRepeat(sheet) > 1 ? `${sheet.name} ×${sheetRepeat(sheet)}` : sheet.name) : '',
        area: v ? v.A : 'not scaled',
        perim: v ? v.P : null,
        doorways: v?.O || null,
        ...Object.fromEntries(FINISH_ROLES.map((r) => [r.role, m.finishes?.[r.role] ? (typeById.get(m.finishes[r.role]!)?.name ?? '') : ''])),
      });
    }
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = solid(COLOR.header);
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }

  // The activity log: every takeoff added, changed or deleted, newest first.
  if (activity.length) {
    const log = wb.addWorksheet(sheetName('Activity', used));
    log.columns = [
      { header: 'When', key: 'at', width: 20, style: { numFmt: 'yyyy-mm-dd hh:mm' } },
      { header: 'Action', key: 'action', width: 10 },
      { header: 'What', key: 'what', width: 10 },
      { header: 'Name', key: 'name', width: 40 },
      { header: 'Sheet', key: 'sheet', width: 10 },
      { header: 'Detail', key: 'detail', width: 24 },
      { header: 'By', key: 'source', width: 16 },
    ];
    for (const e of [...activity].reverse()) {
      log.addRow({ at: new Date(e.at), action: e.action, what: e.what, name: e.name, sheet: e.sheet ?? '', detail: e.detail ?? '', source: e.source });
    }
    log.getRow(1).font = { bold: true };
    log.getRow(1).fill = solid(COLOR.header);
    log.views = [{ state: 'frozen', ySplit: 1 }];
  }

  return wb;
}

export async function exportWorkbook(project: Project, activity: ActivityEvent[] = [], roomOf?: (m: Measurement) => string | null): Promise<Blob> {
  const wb = await buildWorkbook(project, activity, roomOf);
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
