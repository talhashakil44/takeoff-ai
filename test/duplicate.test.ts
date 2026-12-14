import { describe, expect, it } from 'vitest';
import { copyName, duplicateProjectData } from '../src/duplicate';
import { defaultTypes, newProject, type Project } from '../src/model';

function project(): Project {
  const p: Project = { ...newProject('metric'), id: 'orig', name: 'Test project', types: defaultTypes('metric') };
  p.docs = [{ id: 'd1', name: 'Architectural' }];
  p.specs = [{ id: 'sp1', name: 'Spec', book: { docId: 'sp1', name: 'Spec', sections: [{ docId: 'sp1' }] } as never }];
  p.sheets = [
    { id: 's1', docId: 'd1', page: 1, name: 'A1.0', width: 100, height: 100, metersPerPoint: 0.01, scaleLabel: '1:100', scaleSource: 'preset', scaleHints: [], done: true },
  ];
  p.measurements = [{ id: 'm1', sheetId: 's1', typeId: p.types[0].id, points: [[0, 0], [10, 0]], holes: [] }];
  p.sample = true;
  p.sampleEdition = 2;
  return p;
}

describe('duplicating a project', () => {
  it('copies everything with takeoffs, under new ids and the chosen name', () => {
    const p = project();
    const before = JSON.stringify(p);
    const { copy, pdfIds } = duplicateProjectData(p, { name: 'Alternate 1', withTakeoffs: true });
    expect(JSON.stringify(p)).toBe(before);
    expect(copy.id).not.toBe(p.id);
    expect(copy.name).toBe('Alternate 1');
    expect(copy.measurements).toEqual(p.measurements);
    expect(copy.types).toEqual(p.types);
    expect(copy.sheets[0].done).toBe(true);
    expect(pdfIds.size).toBe(2);
    expect(copy.docs[0].id).toBe(pdfIds.get('d1'));
    expect(copy.sheets[0].docId).toBe(pdfIds.get('d1'));
    expect(copy.specs![0].id).toBe(pdfIds.get('sp1'));
    expect(copy.specs![0].book!.docId).toBe(pdfIds.get('sp1'));
    expect(copy.sample).toBeUndefined();
    expect(copy.sampleEdition).toBeUndefined();
  });

  it('without takeoffs keeps drawings, scales and types but no measurements or done marks', () => {
    const p = project();
    const before = JSON.stringify(p);
    const { copy } = duplicateProjectData(p, { name: 'Re-measure', withTakeoffs: false });
    expect(JSON.stringify(p)).toBe(before);
    expect(copy.measurements).toEqual([]);
    expect(copy.types).toEqual(p.types);
    expect(copy.sheets[0].metersPerPoint).toBe(0.01);
    expect(copy.sheets[0].done).toBeUndefined();
    expect(copy.docs).toHaveLength(1);
  });

  it('names a copy that is not taken', () => {
    expect(copyName('Job', new Set())).toBe('Job (copy)');
    expect(copyName('Job', new Set(['Job (copy)', 'Job (copy 2)']))).toBe('Job (copy 3)');
  });
});
