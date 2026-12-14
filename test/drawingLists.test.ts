import { describe, expect, it } from 'vitest';
import { withoutDrawingLists, type IndexedNote } from '../src/smart/index';
import type { Sheet } from '../src/model';

const note = (sheetId: string, heading: string, code: string, text: string): IndexedNote => ({ sheetId, heading, code, text, at: [0, 0], h: 5, box: [0, 0, 1, 1] });
const sheet = (name: string) => ({ id: name, name }) as unknown as Sheet;

describe('drawing lists are not keyed notes', () => {
  const sheets = ['A001', 'A101', 'A301', 'A401', 'C1'].map(sheet);

  it('drops a legend of sheet numbers and a drawing list under a NOTES heading, keeps the real notes', () => {
    const notes = [
      note('A101', 'LEGEND', 'A301', 'BUILDING ELEVATION SEE A300 SERIES SHEETS'),
      note('A101', 'LEGEND', 'A401', 'BUILDING SECTION SEE A400 SERIES SHEETS'),
      note('A101', 'LEGEND', 'A601', 'WALL SECTION SEE A600 SERIES SHEETS'),
      note('A001', 'NOTES', 'S000', 'COVER PAGE'),
      note('A001', 'NOTES', 'S101', 'FOUNDATION PLAN'),
      note('A001', 'NOTES', 'BR-1', 'BRICK'),
      note('A001', 'NOTES', 'CB-1', '190MM CONCRETE BLOCK'),
      note('A001', 'NOTES', 'INS-1', 'EXTRUDED POLYSTYRENE INSULATION BOARD'),
      note('A101', 'DEMOLITION NOTES', 'D1', 'REMOVE EXISTING SIDING AND DISPOSE'),
      note('A101', 'DEMOLITION NOTES', 'D2', 'REMOVE EXISTING WINDOW, SEE ELEVATIONS'),
      // A note numbered like a sheet of the set, but saying what to do.
      note('A101', 'CONSTRUCTION NOTES', 'C1', 'INSTALL NEW HORIZONTAL SIDING'),
    ];
    expect(withoutDrawingLists(notes, sheets).map((n) => n.code)).toEqual(['BR-1', 'CB-1', 'INS-1', 'D1', 'D2', 'C1']);
  });
});
