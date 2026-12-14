import { describe, expect, it } from 'vitest';
import { buildWorkbook } from '../src/exportExcel';
import { newProject, type Project, type Sheet, defaultTypes } from '../src/model';
import { parseScale } from '../src/units';

const mpp = parseScale('1:100')!;
const pts = (meters: number) => meters / mpp;

function sampleProject(): Project {
  const p = { ...newProject('metric'), types: defaultTypes('metric') };
  p.name = 'Test project';
  const sheet = (id: string, name: string, scaled = true): Sheet => ({
    id,
    docId: 'd',
    page: 1,
    name,
    width: 2592,
    height: 1728,
    metersPerPoint: scaled ? mpp : null,
    scaleLabel: scaled ? '1:100' : null,
    scaleSource: scaled ? 'preset' : null,
    scaleHints: [],
  });
  p.sheets = [sheet('s1', 'A2.1'), sheet('s2', 'A2.2'), sheet('s3', 'A9.1', false)];
  const [w1, , floor, , doors] = p.types;
  w1.height = 3;
  p.types.push({ id: 'misc', name: 'Curb', color: '#000', kind: 'linear', height: 0, items: [] });
  p.measurements = [
    { id: 'a', sheetId: 's1', typeId: w1.id, points: [[0, 0], [pts(10), 0]], holes: [] },
    { id: 'b', sheetId: 's1', typeId: w1.id, points: [[0, 0], [0, pts(5)]], holes: [] },
    { id: 'c', sheetId: 's2', typeId: w1.id, points: [[0, 0], [pts(4), 0]], holes: [] },
    { id: 'd', sheetId: 's3', typeId: w1.id, points: [[0, 0], [100, 0]], holes: [] },
    {
      id: 'e',
      sheetId: 's1',
      typeId: floor.id,
      points: [[0, 0], [pts(10), 0], [pts(10), pts(8)], [0, pts(8)]],
      holes: [],
    },
    { id: 'f', sheetId: 's1', typeId: doors.id, points: [[5, 5]], holes: [] },
    { id: 'g', sheetId: 's1', typeId: doors.id, points: [[9, 9]], holes: [] },
    { id: 'h', sheetId: 's2', typeId: 'misc', points: [[0, 0], [pts(2), 0]], holes: [] },
  ];
  return p;
}

const formulaOf = (v: unknown) => (v as { formula?: string })?.formula;

describe('buildWorkbook', () => {
  it('creates the by-division takeoff layout: Cover, Bid Summary, a tab per division, then the lists and detail', async () => {
    const wb = await buildWorkbook(sampleProject());
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Cover',
      'Bid Summary',
      '06 Wood Framing & Partitions',
      '08 Openings',
      '09 Finishes',
      'Unassigned',
      'Assumptions',
      'Pricing Sources',
      'Action List',
      'Assembly Materials',
      'Measurements',
    ]);
  });

  it('writes division rows with the bid workbook columns, groups and subtotal', async () => {
    const wb = await buildWorkbook(sampleProject());
    const ws = wb.getWorksheet('06 Wood Framing & Partitions')!;
    expect(ws.getCell('A1').value).toBe('06 - WOOD FRAMING & PARTITIONS');
    expect((ws.getRow(4).values as unknown[]).slice(1)).toEqual([
      'Mark', 'Item', 'Description / basis', 'Dwg', 'Spec', 'Measured qty', 'Unit', 'Height (m)',
      'Qty for pricing', 'Unit', 'Material $/unit', 'Labour $/unit', 'Unit rate $', 'Incl?', 'Amount $', 'Notes',
    ]);
    // FR1 has no measurements, so the Drywall & framing group holds W1's three sheet rows.
    expect(ws.getCell('A5').value).toBe('GRP');
    expect(ws.getCell('B5').value).toBe('GROUP - Drywall & framing sub');
    expect(ws.getCell('N5').value).toBe('GRP');
    expect(formulaOf(ws.getCell('O5').value)).toBe('SUM(O6:O8)');
    expect([6, 7, 8].map((r) => ws.getCell(`D${r}`).value)).toEqual(['A2.1', 'A2.2', 'A9.1']);
    expect(ws.getCell('A6').value).toBe('W1');
    expect(ws.getCell('F6').value as number).toBeCloseTo(15);
    expect(ws.getCell('G6').value).toBe('M');
    expect(ws.getCell('H6').value).toBe(3);
    expect(formulaOf(ws.getCell('I6').value)).toBe('IF(H6="",F6,F6*H6)');
    expect(formulaOf(ws.getCell('J6').value)).toBe('IF(H6="",G6,IF(UPPER(G6)="M","M2",G6))');
    expect(formulaOf(ws.getCell('M6').value)).toBe('N(K6)+N(L6)');
    expect(ws.getCell('N6').value).toBe(1);
    expect(formulaOf(ws.getCell('O6').value)).toBe('I6*M6*N6');
    expect(String(ws.getCell('P6').value)).toContain('2 takeoffs');
    // The unscaled sheet shows zero with a note rather than a guess.
    expect(ws.getCell('F8').value).toBe(0);
    expect(String(ws.getCell('P8').value)).toContain('no scale');
    // A blank row, then the subtotal that skips GRP rows, then the reference block.
    expect(ws.getCell('B10').value).toBe('SUBTOTAL');
    expect(formulaOf(ws.getCell('O10').value)).toBe('SUMIF(A5:A8,"<>GRP",O5:O8)');
    expect(String(ws.getCell('A12').value)).toMatch(/^REFERENCE BLOCK/);
  });

  it('leaves height blank for linear types not priced by area', async () => {
    const wb = await buildWorkbook(sampleProject());
    const ws = wb.getWorksheet('Unassigned')!;
    expect(ws.getCell('B5').value).toBe('Curb');
    expect(ws.getCell('H5').value).toBeNull();
    expect(ws.getCell('F5').value as number).toBeCloseTo(2);
  });

  it('links the Bid Summary to each division subtotal, with allowances and the total base bid', async () => {
    const wb = await buildWorkbook(sampleProject());
    const s = wb.getWorksheet('Bid Summary')!;
    expect(s.getCell('A5').value).toBe('06 - WOOD FRAMING & PARTITIONS');
    expect(formulaOf(s.getCell('B5').value)).toBe("'06 Wood Framing & Partitions'!O10");
    expect(s.getCell('C5').value).toBe(0.2);
    expect(formulaOf(s.getCell('B8').value)).toBe("'Unassigned'!O7");
    expect(s.getCell('A9').value).toBe('Construction subtotal (markup included)');
    expect(formulaOf(s.getCell('E9').value)).toBe('SUM(E5:E8)');
    expect(String(s.getCell('A11').value)).toMatch(/^CASH ALLOWANCES/);
    expect(s.getCell('A12').value).toBe('Total cash allowances');
    expect(s.getCell('A13').value).toBe('Contingencies stipulated by the tender documents');
    expect(s.getCell('A15').value).toBe('TOTAL BASE BID (excl. HST)');
    expect(formulaOf(s.getCell('E15').value)).toBe('E9+E12+E13');
  });

  it('flags unscaled sheets and types with no division on the Action List', async () => {
    const ws = (await buildWorkbook(sampleProject())).getWorksheet('Action List')!;
    const lines = [...Array(ws.rowCount).keys()].map((i) => String(ws.getCell(`A${i + 1}`).value ?? ''));
    expect(lines.some((l) => l.includes('no scale') && l.includes('A9.1'))).toBe(true);
    expect(lines.some((l) => l.includes('no division') && l.includes('Curb'))).toBe(true);
  });

  it('writes an imperial project in LF and SF, and a metric one never in imperial units', async () => {
    const metric = await buildWorkbook(sampleProject());
    const units = (wb: typeof metric) =>
      wb.worksheets
        .filter((w) => /^\d|Unassigned/.test(w.name))
        .flatMap((w) => [...Array(w.rowCount).keys()].map((i) => w.getCell(`G${i + 5}`).value))
        .filter((v): v is string => typeof v === 'string');
    expect(new Set(units(metric))).toEqual(new Set(['M', 'M2', 'EA']));

    const p = sampleProject();
    p.units = 'imperial';
    p.sheets = p.sheets.map((x) => (x.metersPerPoint ? { ...x, metersPerPoint: parseScale('1/8" = 1\'-0"')! } : x));
    const imperial = await buildWorkbook(p);
    expect(new Set(units(imperial))).toEqual(new Set(['LF', 'SF', 'EA']));
    const ws = imperial.getWorksheet('06 Wood Framing & Partitions')!;
    expect(ws.getCell('H4').value).toBe('Height (ft)');
    expect(formulaOf(ws.getCell('J6').value)).toBe('IF(H6="",G6,IF(UPPER(G6)="LF","SF",G6))');
  });
});

describe('room finishes in the workbook', () => {
  it('lists named rooms with their finishes, and counts them in the finish types', async () => {
    const p = sampleProject();
    const [, , floor, ceiling] = p.types;
    const room = p.measurements.find((m) => m.id === 'e')!;
    room.label = '101 LOBBY';
    room.finishes = { ceiling: ceiling.id };
    const wb = await buildWorkbook(p);
    const ws = wb.getWorksheet('Room Finishes')!;
    expect(ws.getRow(2).values).toEqual([undefined, '101 LOBBY', 'A2.1', expect.closeTo(80, 3), expect.closeTo(36, 3), undefined, '', '', '', 'Ceiling']);
    // The ceiling type carries the room's 80 m² on the finishes tab.
    const fin = wb.getWorksheet('09 Finishes')!;
    const rows = [...Array(fin.rowCount).keys()].map((i) => fin.getRow(i + 1));
    const ceil = rows.find((r) => r.getCell('B').value === 'Ceiling')!;
    expect(ceil.getCell('F').value as number).toBeCloseTo(80);
    expect(floor.name).toBe('Floor finish');
  });

  it('leaves out areas a legend found, which are a finish named by their room', async () => {
    const p = sampleProject();
    const room = p.measurements.find((m) => m.id === 'e')!;
    room.label = '101 LOBBY';
    p.measurements.push({ ...room, id: 'legend-area', label: '101 LOBBY', source: 'legend' });
    const ws = (await buildWorkbook(p)).getWorksheet('Room Finishes')!;
    expect(ws.rowCount).toBe(2);
  });
});
