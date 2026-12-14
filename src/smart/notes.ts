import type { PageText } from '../pageText';

/**
 * Keyed notes: the lists a sheet explains its note tags with. A hexagon D1 on a demolition plan
 * means the D1 in that sheet's DEMOLITION NOTES; a circle C3 on an elevation means the C3 in the
 * CONSTRUCTION NOTES; a 12 in a hexagon means keynote 12 in the KEYNOTES. Each list is read from
 * the sheet's own text: a heading naming notes (or a legend), and under it the codes, each with
 * its note written to its right. Nothing here is tied to one office's letters or numbering.
 */

export type Box = [number, number, number, number];

export interface KeyedNote {
  /** As drawn: D1, C5, KN-3, 12. */
  code: string;
  /** The list it is in, as written: DEMOLITION NOTES, KEYNOTES. */
  heading: string;
  /** The note, its lines joined. */
  text: string;
  /** The code's centre and height on the sheet. */
  at: [number, number];
  h: number;
  /** The code and its note together on the sheet. */
  box: Box;
}

const level = (t: PageText) => !t.angle || Math.abs(Math.sin(t.angle)) < 0.1;
/** A note's code: letters then a number (D1, C12, KN-3, EN4A), or a number alone (keynotes). */
export const NOTE_CODE = /^(?:[A-Z]{1,3}-?\d{1,3}[A-Z]?|\d{1,3}[A-Z]?)$/;
const NUMERIC = /^\d/;
/** A heading naming a list of notes: DEMOLITION NOTES, KEYNOTES, KEYED NOTES, SHEET NOTES, NOTES LEGEND. */
const NOTE_HEAD = /\b(?:KEY\s*NOTES?|KEYED\s+NOTES?|NOTES|LEGEND)\b/i;
/** A list numbered by plain numbers is only read as tags when it says it is keyed. */
const KEYED = /\bKEY/i;

const left = (t: PageText) => t.cx - t.w / 2;
const right = (t: PageText) => t.cx + t.w / 2;

/** Text runs on one line written next to each other, joined (a note line the PDF split in pieces). */
export function joinRuns(texts: PageText[]): PageText[] {
  const sorted = [...texts].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const rows: PageText[][] = [];
  for (const t of sorted) {
    const row = rows.find((r) => {
      const last = r[r.length - 1];
      return Math.abs(last.cy - t.cy) < 0.35 * Math.max(last.h, t.h) && Math.abs(last.h - t.h) < 0.35 * Math.max(last.h, t.h) && left(t) >= right(last) - 0.5 * t.h && left(t) - right(last) < 1.6 * t.h;
    });
    if (row) row.push(t);
    else rows.push([t]);
  }
  return rows.map((r) => {
    if (r.length === 1) return r[0];
    const x0 = left(r[0]);
    const x1 = Math.max(...r.map(right));
    return { str: r.map((t) => t.str.trim()).join(' '), cx: (x0 + x1) / 2, cy: r.reduce((s, t) => s + t.cy, 0) / r.length, w: x1 - x0, h: Math.max(...r.map((t) => t.h)) };
  });
}

/**
 * The keyed notes on a sheet. `exclude`: boxes already read as something else (a schedule, whose
 * marks also have text beside them).
 */
export function readKeyedNotes(texts: PageText[], exclude: Box[] = []): KeyedNote[] {
  const inside = (t: PageText) => exclude.some(([x0, y0, x1, y1]) => t.cx > x0 && t.cx < x1 && t.cy > y0 && t.cy < y1);
  const flat = texts.filter((t) => level(t) && !inside(t) && t.str.trim());
  const isCode = (t: PageText) => NOTE_CODE.test(t.str.trim());
  const rows = joinRuns(flat.filter((t) => !isCode(t)));
  const allCodes = flat.filter(isCode);
  // A heading stands on its own: a short line naming notes that is not itself a note beside a code (SEE NOTES ON A2.1).
  const besideCode = (t: PageText) => allCodes.some((c) => Math.abs(c.cy - t.cy) < 1.5 * c.h && left(t) - right(c) > -0.2 * c.h && left(t) - right(c) < 12 * c.h);
  const heads = rows.filter((t) => NOTE_HEAD.test(t.str) && t.str.trim().split(/\s+/).length <= 6 && !besideCode(t));
  if (!heads.length) return [];
  const lines = rows.filter((t) => !heads.includes(t) && /[A-Z]{3}/i.test(t.str));

  // Each code under a heading: the nearest heading above it, its own column's first.
  const headOf = new Map<PageText, PageText>();
  // How far the code sits from its heading: a list's own entry is close under it, a tag on the drawing far off.
  const far = new Map<PageText, number>();
  for (const c of allCodes) {
    const best = heads
      .filter((hd) => hd.cy < c.cy && c.cy - hd.cy < 80 * hd.h && left(hd) - right(c) < 40 * c.h && left(c) - right(hd) < 80 * c.h)
      .map((hd) => [c.cy - hd.cy + 0.5 * Math.abs(left(hd) - left(c)), hd] as const)
      .sort((a, b) => a[0] - b[0])[0];
    if (!best) continue;
    if (NUMERIC.test(c.str.trim()) && !KEYED.test(best[1].str)) continue;
    headOf.set(c, best[1]);
    far.set(c, best[0] / best[1].h);
  }
  const listed = [...headOf.keys()];

  // Each line of text belongs to the code it is beside: just to its left, nearest in height.
  const gap = (c: PageText, l: PageText) => left(l) - right(c);
  const owner = new Map<PageText, PageText[]>();
  for (const l of lines) {
    const c = listed.filter((x) => gap(x, l) > -0.2 * x.h && gap(x, l) < 12 * x.h).sort((a, b) => Math.abs(a.cy - l.cy) - Math.abs(b.cy - l.cy) || gap(a, l) - gap(b, l))[0];
    if (c) owner.set(c, [...(owner.get(c) ?? []), l]);
  }

  const found: (KeyedNote & { head: PageText; col: number; far: number })[] = [];
  for (const c of listed) {
    const mine = (owner.get(c) ?? []).sort((a, b) => a.cy - b.cy);
    if (!mine.length) continue;
    // The note: the lines level with the code, and those continuing them above and below.
    const start = mine.reduce((a, b) => (Math.abs(b.cy - c.cy) < Math.abs(a.cy - c.cy) ? b : a));
    if (Math.abs(start.cy - c.cy) > 3 * Math.max(c.h, start.h)) continue;
    const x0 = left(start);
    const aligned = mine.filter((l) => Math.abs(left(l) - x0) < Math.max(c.h, l.h) * 0.8);
    let i = aligned.indexOf(start);
    let j = i;
    const step = (a: PageText, b: PageText) => b.cy - a.cy < 2.2 * Math.max(a.h, b.h);
    while (i > 0 && step(aligned[i - 1], aligned[i])) i--;
    while (j < aligned.length - 1 && step(aligned[j], aligned[j + 1])) j++;
    const block = aligned.slice(i, j + 1);
    const code = c.str.trim();
    const parts = [c, ...block];
    const box: Box = [Math.min(...parts.map(left)) - 3, Math.min(...parts.map((t) => t.cy - t.h)) - 3, Math.max(...parts.map(right)) + 3, Math.max(...parts.map((t) => t.cy + t.h)) + 3];
    const head = headOf.get(c)!;
    found.push({
      code,
      heading: head.str.replace(/[:\s]+$/, '').replace(/\s+/g, ' ').trim(),
      text: block.map((l) => l.str.trim()).join(' ').replace(/\s+/g, ' '),
      at: [c.cx, c.cy],
      h: c.h,
      box,
      head,
      col: left(c),
      far: far.get(c)!,
    });
  }
  // A list has its codes in a column: a code with no other lined up under the same heading is a tag
  // that happens to have words beside it, not an entry.
  const inColumn = found.filter((n) => found.some((o) => o !== n && o.head === n.head && Math.abs(o.col - n.col) < Math.max(n.h, o.h)));
  // One entry per code. Tags drawn on the plan can line up in a column with words beside them too
  // (C1 and C2 each beside EX. ROOF TO REMAIN); the list's own C1 is the one close under its heading.
  const best = new Map<string, (typeof found)[number]>();
  for (const n of inColumn) {
    const key = n.code.toUpperCase();
    const had = best.get(key);
    if (!had || n.far < had.far) best.set(key, n);
  }
  // A false column loses its place to the real entries: what is left of it on its own is no list.
  const kept = inColumn.filter((n) => best.get(n.code.toUpperCase()) === n);
  return kept
    .filter((n) => kept.some((o) => o !== n && o.head === n.head && Math.abs(o.col - n.col) < Math.max(n.h, o.h)))
    .map(({ head: _head, col: _col, far: _far, ...n }) => n);
}
