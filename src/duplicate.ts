import { filesOf, newId, type Project } from './model';

export interface DuplicateOptions {
  name: string;
  /**
   * true: everything, takeoffs included (a bid alternate). false: the drawings, specs, sheet
   * scales and takeoff types, with no takeoffs, to measure the job again from the same set.
   */
  withTakeoffs: boolean;
}

/**
 * A copy of a project to change separately. Every drawing and spec file gets a new id, so its
 * PDF is stored twice and deleting one project never takes the other's. The original object
 * is not changed (nothing here writes to it).
 */
export function duplicateProjectData(p: Project, opts: DuplicateOptions): { copy: Project; pdfIds: Map<string, string> } {
  const pdfIds = new Map(filesOf(p).map((d) => [d.id, newId()]));
  const docId = (id: string) => pdfIds.get(id) ?? id;
  const copy: Project = {
    ...p,
    id: newId(),
    name: opts.name,
    docs: p.docs.map((d) => ({ ...d, id: docId(d.id) })),
    ...(p.specs
      ? {
          specs: p.specs.map((d) => ({
            ...d,
            id: docId(d.id),
            ...(d.book ? { book: { ...d.book, docId: docId(d.id), sections: d.book.sections.map((x) => ({ ...x, docId: docId(d.id) })) } } : {}),
          })),
        }
      : {}),
    sheets: p.sheets.map((x) => ({ ...x, docId: docId(x.docId) })),
  };
  // A copy is the user's own project, never a sample to be replaced by a newer edition.
  delete copy.sample;
  delete copy.sampleEdition;
  if (!opts.withTakeoffs) {
    copy.measurements = [];
    // Progress marks belong to the takeoff that was done; the new one starts unmarked.
    copy.sheets = copy.sheets.map(({ done: _done, ...x }) => x);
  }
  return { copy, pdfIds };
}

/** "<name> (copy)", or "(copy 2)" and so on when that is taken. */
export function copyName(name: string, taken: Set<string>): string {
  let next = `${name} (copy)`;
  for (let n = 2; taken.has(next); n++) next = `${name} (copy ${n})`;
  return next;
}
