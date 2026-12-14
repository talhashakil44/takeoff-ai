import { describe, expect, it } from 'vitest';
import type { SetAccess } from '../src/automate/set';
import type { Segment } from '../src/fill/vectors';
import { buildGraph } from '../src/graph/graph';
import type { Sheet } from '../src/model';
import type { PageText } from '../src/pageText';
import { readKeyedNotes } from '../src/smart/notes';

const text = (str: string, x0: number, cy: number, h = 6): PageText => ({ str, cx: x0 + (str.length * h * 0.6) / 2, cy, w: str.length * h * 0.6, h });
const sheet = (id: string, name: string, title = ''): Sheet => ({ id, docId: 'd', page: 1, name, title, width: 2000, height: 1400, metersPerPoint: null, scaleLabel: null, scaleSource: null, scaleHints: [] });

/** Two lists side by side, laid out as offices draw them: codes in a column, notes to their right, a second column carrying on. */
function notesSheet(): PageText[] {
  return [
    text('DEMOLITION NOTES', 140, 60, 9),
    text('D1', 90, 92, 9),
    text('REMOVE AND DISCARD EX CLADDING AND ASSOCIATED TRIMS.', 120, 84),
    text('PROTECT AND REINSTALL FIXTURES TO THEIR ORIGINAL', 120, 92),
    text('LOCATIONS.', 120, 100),
    text('D2', 90, 130, 9),
    text('REMOVE AND REPLACE EX SOFFIT ALONG NEW CLADDING.', 120, 126),
    text('COLOUR TO MATCH EX.', 120, 134),
    text('D3', 90, 165, 9),
    text('REMOVE AND DISCARD EXISTING EAVESTROUGH.', 120, 165),
    // The second column of the same list, with no heading of its own.
    text('D8', 600, 80, 9),
    text('REMOVE AND SALVAGE EX SIGNAGE PRIOR TO CLADDING.', 630, 76),
    text('REINSTALL PER ORIGINAL CONDITIONS.', 630, 84),
    text('D9', 600, 112, 9),
    text('REMOVE EX TRIM AT FASCIA AND INSTALL NEW FLASHING.', 630, 112),
    text('CONSTRUCTION NOTES', 630, 150, 9),
    text('C1', 600, 180, 9),
    text('INSTALL NEW HORIZONTAL CLADDING (TYPE 1).', 630, 176),
    text('PROVIDE ALL REQUIRED FURRING AND TRIMS.', 630, 184),
    text('C2', 600, 210, 9),
    text('INSTALL NEW VERTICAL CLADDING (TYPE 1).', 630, 210),
    text('C5', 600, 240, 9),
    text('RE-PAINT EXISTING METAL SURFACES.', 630, 240),
  ];
}

describe('keyed notes', () => {
  it('reads each code with its note and the list it is in, across columns', () => {
    const notes = readKeyedNotes(notesSheet());
    const by = Object.fromEntries(notes.map((n) => [n.code, n]));
    expect(Object.keys(by).sort()).toEqual(['C1', 'C2', 'C5', 'D1', 'D2', 'D3', 'D8', 'D9']);
    expect(by.D1.text).toBe('REMOVE AND DISCARD EX CLADDING AND ASSOCIATED TRIMS. PROTECT AND REINSTALL FIXTURES TO THEIR ORIGINAL LOCATIONS.');
    expect(by.D2.text).toBe('REMOVE AND REPLACE EX SOFFIT ALONG NEW CLADDING. COLOUR TO MATCH EX.');
    expect(by.D3.text).toBe('REMOVE AND DISCARD EXISTING EAVESTROUGH.');
    expect(by.D8.heading).toBe('DEMOLITION NOTES');
    expect(by.D8.text).toContain('REINSTALL PER ORIGINAL CONDITIONS.');
    expect(by.C1.heading).toBe('CONSTRUCTION NOTES');
    expect(by.C1.text).toBe('INSTALL NEW HORIZONTAL CLADDING (TYPE 1). PROVIDE ALL REQUIRED FURRING AND TRIMS.');
    expect(by.C5.text).toBe('RE-PAINT EXISTING METAL SURFACES.');
  });

  it('reads any office’s codes: numbered keynotes and other letters', () => {
    const notes = readKeyedNotes([
      text('KEYNOTES', 100, 40, 9),
      text('1', 90, 70, 8),
      text('NEW ROOF DRAIN TO MATCH EXISTING.', 110, 70),
      text('2', 90, 90, 8),
      text('PATCH AND REPAIR ROOF MEMBRANE.', 110, 90),
      text('SHEET NOTES', 500, 40, 9),
      text('EN-1', 490, 70, 8),
      text('CONDUIT TO PANEL.', 520, 70),
      text('EN-2', 490, 90, 8),
      text('RELOCATE EXISTING RECEPTACLE.', 520, 90),
    ]);
    expect(notes.map((n) => `${n.code}:${n.heading}`).sort()).toEqual(['1:KEYNOTES', '2:KEYNOTES', 'EN-1:SHEET NOTES', 'EN-2:SHEET NOTES']);
  });

  it('does not take numbered general notes or a lone tag beside a label for a keyed list', () => {
    expect(
      readKeyedNotes([
        text('GENERAL NOTES', 100, 40, 9),
        text('1', 90, 70),
        text('ALL DIMENSIONS ARE TO BE VERIFIED ON SITE.', 110, 70),
        text('2', 90, 90),
        text('DO NOT SCALE DRAWINGS.', 110, 90),
      ]),
    ).toEqual([]);
  });

  it('keeps the list’s own entry when tags on the drawing line up with words beside them', () => {
    const notes = readKeyedNotes([
      // A heading in the corner, and far under it two tags on the roof plan, each beside a label.
      text('GENERAL NOTES', 170, 69, 9),
      text('C1', 1259, 184, 13),
      text('EX. ROOF TO REMAIN', 1337, 174, 8),
      text('C2', 1268, 381, 13),
      text('EX. ROOF TO REMAIN', 1372, 372, 8),
      // The real list, lower down.
      text('CONSTRUCTION NOTES', 975, 754, 9),
      text('C1', 947, 782, 7),
      text('INSTALL NEW HORIZONTAL SIDING (TYPE 1).', 975, 782, 7),
      text('C2', 946, 818, 7),
      text('INSTALL NEW VERTICAL SIDING (TYPE 1).', 975, 818, 7),
      text('C3', 947, 856, 7),
      text('INSTALL NEW VERTICAL SIDING AT BOW WINDOW SILL.', 975, 856, 7),
    ]);
    expect(notes.map((n) => `${n.code}:${n.heading}:${n.text}`)).toEqual([
      'C1:CONSTRUCTION NOTES:INSTALL NEW HORIZONTAL SIDING (TYPE 1).',
      'C2:CONSTRUCTION NOTES:INSTALL NEW VERTICAL SIDING (TYPE 1).',
      'C3:CONSTRUCTION NOTES:INSTALL NEW VERTICAL SIDING AT BOW WINDOW SILL.',
    ]);
  });

  it('links each tag on the drawings to its note: this sheet’s list first, then its trade’s other sheets', async () => {
    const elev = sheet('e', 'A1.0', 'ELEVATIONS');
    const detail = sheet('x', 'A2.0', 'DETAILS');
    const struct = sheet('s', 'S1.0', 'FOUNDATION PLAN');
    const doors = sheet('k', 'A6.0', 'SCHEDULES');
    const texts: Record<string, PageText[]> = {
      // The plan's own tags, drawn bigger than the notes' text, and a dimension that reads 12.
      e: [...notesSheet(), text('D1', 400, 700, 9), text('C1', 900, 650, 14), text('C5', 1000, 900, 12), text('12', 1200, 600, 6)],
      // No list here: C1 and D8 are the elevation sheet's; D1 is the door schedule's door.
      x: [text('C1', 300, 300, 12), text('D8', 500, 400, 12), text('D1', 700, 500, 6)],
      // A column mark on a structural plan is not the architect's C1.
      s: [text('C1', 300, 300, 9), text('FOOTING', 340, 300)],
      k: [text('DOOR SCHEDULE', 200, 80, 12), text('MARK', 100, 140), text('MATERIAL', 163, 140, 5), text('D1', 104, 162), text('HM', 164, 162), text('D2', 104, 182), text('WD', 164, 182)],
    };
    const access: SetAccess = { page: async () => null, texts: async (s) => texts[s.id], segments: async () => [] as Segment[] };
    const g = await buildGraph([elev, detail, struct, doors], access);

    const notesOn = (id: string) => g.links[id].filter((l) => l.kind === 'note');
    const onElev = notesOn('e');
    expect(onElev.map((l) => l.label).sort()).toEqual(['C1', 'C5', 'D1']);
    const d1 = onElev.find((l) => l.label === 'D1')!;
    expect(d1.to).toHaveLength(1);
    expect(d1.to[0].sheetId).toBe('e');
    expect(d1.to[0].label).toBe('D1 in the Demolition Notes (A1.0)');
    expect(d1.detail).toMatch(/^REMOVE AND DISCARD EX CLADDING/);
    // On its own sheet D1 is the note, not the door.
    expect(g.links.e.some((l) => l.kind === 'tag' && l.label === 'D1')).toBe(false);

    const onDetail = notesOn('x');
    expect(onDetail.map((l) => l.label).sort()).toEqual(['C1', 'D8']);
    expect(onDetail.find((l) => l.label === 'C1')!.detail).toMatch(/HORIZONTAL CLADDING/);
    expect(g.links.x.find((l) => l.label === 'D1')?.kind).toBe('tag');

    expect(notesOn('s')).toEqual([]);

    // The list's own entry links back to every place its tag is drawn.
    const back = g.links.e.find((l) => l.kind === 'definition' && l.node === 'note:e:C1')!;
    expect(back.to.map((p) => p.sheetId).sort()).toEqual(['e', 'x']);
  });
});
