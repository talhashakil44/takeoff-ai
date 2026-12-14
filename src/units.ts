import type { Project, Units } from './model';

/** Metres covered by one PDF point on paper (1 pt = 1/72 in). */
const PAPER_M_PER_PT = 0.0254 / 72;
const M_PER_FT = 0.3048;

export const SCALE_PRESETS: Record<Units, string[]> = {
  metric: ['1:1000', '1:500', '1:250', '1:200', '1:100', '1:75', '1:50', '1:25', '1:20', '1:10', '1:5'],
  imperial: [
    '1/16" = 1\'-0"',
    '3/32" = 1\'-0"',
    '1/8" = 1\'-0"',
    '3/16" = 1\'-0"',
    '1/4" = 1\'-0"',
    '3/8" = 1\'-0"',
    '1/2" = 1\'-0"',
    '3/4" = 1\'-0"',
    '1" = 1\'-0"',
    '1 1/2" = 1\'-0"',
    '1" = 10\'',
    '1" = 20\'',
    '1" = 30\'',
    '1" = 40\'',
    '1" = 50\'',
    '1" = 100\'',
  ],
};

function parseFraction(text: string): number | null {
  const t = text.trim();
  let match = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (match) return Number(match[1]) + Number(match[2]) / Number(match[3]);
  match = /^(\d+)\/(\d+)$/.exec(t);
  if (match) return Number(match[1]) / Number(match[2]);
  match = /^\d+(\.\d+)?$/.exec(t);
  if (match) return Number(t);
  return null;
}

/**
 * Parses a drawing scale notation into real metres per PDF point.
 * Accepts ratios ("1:100", "1 : 50") and imperial notation
 * ("1/8\" = 1'-0\"", "1\" = 20'").
 */
export function parseScale(label: string): number | null {
  const ratio = /^\s*1\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(label);
  if (ratio) {
    const n = Number(ratio[1]);
    return n > 0 ? n * PAPER_M_PER_PT : null;
  }
  // Architectural: <paper inches>" = 1'-0"
  const arch = /^\s*([\d\s/.]+?)\s*"\s*=\s*1\s*'\s*(?:-\s*0\s*"?)?\s*$/.exec(label);
  if (arch) {
    const paperIn = parseFraction(arch[1]);
    if (!paperIn || paperIn <= 0) return null;
    return (M_PER_FT / paperIn) * (1 / 72);
  }
  // Engineering: 1" = <feet>'
  const eng = /^\s*1\s*"\s*=\s*(\d+(?:\.\d+)?)\s*'\s*$/.exec(label);
  if (eng) {
    const feet = Number(eng[1]);
    return feet > 0 ? (feet * M_PER_FT) / 72 : null;
  }
  return null;
}

/** Ratios used for drawing scales; other "1:n" text on sheets is usually a callout or note. */
const STANDARD_RATIOS = new Set([
  2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000,
]);

/** Finds standard ratio scale notations ("1 : 100") in sheet text, excluding 1:1. */
export function findScaleHints(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/(?<![\d.])1\s*:\s*(\d{1,4})(?![\d.])/g)) {
    const n = Number(match[1]);
    if (STANDARD_RATIOS.has(n)) found.add(`1:${n}`);
  }
  const metric = [...found].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
  // Imperial notes: 1/8" = 1'-0", 1 1/2"=1'-0", 1" = 20' (straight or curly quotes, any spacing).
  const imperial = new Set<string>();
  const inch = `(?:"|''|\u2033|\u201d)`;
  const foot = `(?:'|\u2032|\u2019)`;
  // The whole part of a mixed number is only ever 1 (1 1/2" = 1'-0"): a longer number
  // before a fraction is something else (a sheet number, "A-101 1/4" = 1'-0"").
  const re = new RegExp(`(?<![\\d/])((?:1\\s+)?\\d+\\/\\d+|\\d+)\\s*${inch}\\s*=\\s*(\\d+)\\s*${foot}(?:\\s*-?\\s*0\\s*${inch})?`, 'g');
  for (const match of text.matchAll(re)) {
    const paper = parseFraction(match[1]);
    if (!paper) continue;
    const mpp = (Number(match[2]) * M_PER_FT) / (paper * 72);
    const preset = SCALE_PRESETS.imperial.find((l) => Math.abs(parseScale(l)! / mpp - 1) < 0.005);
    if (preset) imperial.add(preset);
  }
  return [...metric, ...SCALE_PRESETS.imperial.filter((l) => imperial.has(l))];
}

/**
 * Parses a real-world length typed by the user into metres.
 * Metric: "3.5" (m), "3500mm", "350cm", "3.5m". Imperial: "12.5" (ft), "12'6\"", "12' 6 1/2\"", "150\"".
 */
export function parseLength(input: string, units: Units): number | null {
  const t = input.trim().toLowerCase();
  if (!t) return null;
  const metric = /^(\d+(?:\.\d+)?)\s*(mm|cm|m)?$/.exec(t);
  if (metric && (units === 'metric' || metric[2])) {
    const value = Number(metric[1]);
    const factor = metric[2] === 'mm' ? 0.001 : metric[2] === 'cm' ? 0.01 : metric[2] === 'm' ? 1 : 1;
    return value > 0 ? value * factor : null;
  }
  if (units === 'imperial' && /^\d+(\.\d+)?$/.test(t)) {
    const value = Number(t);
    return value > 0 ? value * M_PER_FT : null;
  }
  const imperial = /^(?:(\d+(?:\.\d+)?)\s*')?\s*-?\s*(?:([\d\s/.]+?)\s*")?$/.exec(t);
  if (imperial && (imperial[1] || imperial[2])) {
    const feet = imperial[1] ? Number(imperial[1]) : 0;
    const inches = imperial[2] ? parseFraction(imperial[2]) : 0;
    if (inches === null) return null;
    const total = feet + inches / 12;
    return total > 0 ? total * M_PER_FT : null;
  }
  return null;
}

/** Converts metres to project length units (m or ft). */
export const toLength = (meters: number, units: Units): number =>
  units === 'metric' ? meters : meters / M_PER_FT;

/** Converts square metres to project area units (m² or SF). */
export const toArea = (sqMeters: number, units: Units): number =>
  units === 'metric' ? sqMeters : sqMeters / (M_PER_FT * M_PER_FT);

export const lengthUnit = (units: Units): string => (units === 'metric' ? 'm' : 'ft');
export const areaUnit = (units: Units): string => (units === 'metric' ? 'm²' : 'SF');

export function formatQty(value: number): string {
  const digits = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
  return value.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** A calibrated scale written as the nearest familiar notation, e.g. "≈ 1:200" or "≈ 1/8\" = 1'-0\"". */
export function equivalentScale(metersPerPoint: number, units: Units): string {
  const ratio = metersPerPoint / (0.0254 / 72);
  if (units === 'metric') return `≈ 1:${ratio >= 20 ? Math.round(ratio) : Number(ratio.toFixed(1))}`;
  // Paper inches per real foot.
  const inchesPerFoot = 12 / ratio;
  const sixteenths = Math.round(inchesPerFoot * 16);
  if (sixteenths >= 1 && Math.abs(sixteenths / 16 - inchesPerFoot) / inchesPerFoot < 0.02) {
    const whole = Math.floor(sixteenths / 16);
    let num = sixteenths % 16;
    let den = 16;
    while (num && num % 2 === 0) {
      num /= 2;
      den /= 2;
    }
    const frac = num ? `${whole ? `${whole} ` : ''}${num}/${den}` : `${whole}`;
    return `≈ ${frac}" = 1'-0"`;
  }
  return `≈ 1" = ${Math.round(ratio / 12)}'`;
}


/*
 * Unit labels on assembly items. A formula works in the project's units (L in m or ft, A in
 * m² or SF), so a label from the other system is simply wrong: a type made in an imperial
 * project and used in a metric one would show "ft" and "SF" against metre quantities.
 */
const IMPERIAL_TO_METRIC: Record<string, string> = {
  ft: 'm',
  lf: 'm',
  'lin ft': 'm',
  sf: 'm²',
  ft2: 'm²',
  'ft²': 'm²',
  'sq ft': 'm²',
  sqft: 'm²',
  cf: 'm³',
  ft3: 'm³',
  'ft³': 'm³',
  cy: 'm³',
  yd3: 'm³',
  'yd³': 'm³',
};
const METRIC_TO_IMPERIAL: Record<string, string> = {
  m: 'ft',
  lm: 'ft',
  'm²': 'SF',
  m2: 'SF',
  sm: 'SF',
  'm³': 'CY',
  m3: 'CY',
};
const isCubicYards = (u: string) => /^(cy|yd3|yd³)$/i.test(u.trim());

/**
 * An assembly item's unit label and formula in the given units. Lengths and areas only need
 * their label: the formula's variables are already in project units. Cubic yards are cubic
 * feet ÷ 27, so a CY formula ending in "/ 27" loses it in metric (m³ straight from m² × m),
 * and a metric volume gains it in imperial.
 */
export function itemInUnits(item: { unit: string; formula: string }, units: Units): { unit: string; formula: string } {
  const key = item.unit.trim().toLowerCase();
  if (units === 'metric') {
    const unit = IMPERIAL_TO_METRIC[key];
    if (!unit) return item;
    if (isCubicYards(item.unit)) {
      // The one "/ 27" that turns cubic feet into yards ("A * T / 27 * 1.05", "(…) / 27").
      const per = [...item.formula.matchAll(/\s*\/\s*27(?![\d.])/g)];
      if (per.length !== 1) return item;
      const formula = item.formula.replace(per[0][0], '').trim();
      return { unit, formula: /^\((?:[^()]|\([^()]*\))*\)$/.test(formula) ? formula.slice(1, -1).trim() : formula };
    }
    return { unit, formula: item.formula };
  }
  const unit = METRIC_TO_IMPERIAL[key];
  if (!unit) return item;
  if (unit === 'CY') return { unit, formula: `(${item.formula.trim()}) / 27` };
  return { unit, formula: item.formula };
}

/** A takeoff type's item labels (and volume formulas) set to the project's units. Its sizes are left alone. */
export function typeItemsInUnits<T extends { items: { unit: string; formula: string }[] }>(type: T, units: Units): T {
  let changed = false;
  const items = type.items.map((it) => {
    const next = itemInUnits(it, units);
    if (next === it || (next.unit === it.unit && next.formula === it.formula)) return it;
    changed = true;
    return { ...it, ...next };
  });
  return changed ? { ...type, items } : type;
}

/** A takeoff type moved from one unit system to the other: heights and sizes converted, item labels too. */
export function typeInUnits<T extends { height: number; width?: number; depth?: number; thickness?: number; items: { unit: string; formula: string }[] }>(
  type: T,
  from: Units,
  to: Units,
): T {
  if (from === to) return typeItemsInUnits(type, to);
  const f = to === 'imperial' ? 1 / M_PER_FT : M_PER_FT;
  const conv = (v: number | undefined) => (v === undefined ? v : Math.round(v * f * 1000) / 1000);
  return typeItemsInUnits({ ...type, height: conv(type.height) ?? 0, width: conv(type.width), depth: conv(type.depth), thickness: conv(type.thickness) }, to);
}

/**
 * A project whose item labels match its units: a type copied from a project in the other
 * units, or one switched before labels were converted, said "ft" and "SF" in a metric project.
 * The same project object when nothing needed changing.
 */
export function withUnitLabels(p: Project): Project {
  let changed = false;
  const types = p.types.map((t) => {
    const next = typeItemsInUnits(t, p.units);
    if (next !== t) changed = true;
    return next;
  });
  return changed ? { ...p, types } : p;
}

/**
 * A project switched to the other units: its types (sizes and item labels) and the room ceiling
 * heights read from finish schedules, which are kept in project units too. Drawn geometry is in
 * metres already and needs nothing. Numbers typed into material formulas are left as they are.
 */
export function projectInUnits<P extends Project>(p: P, to: Units): P {
  if (p.units === to) return p;
  const f = to === 'imperial' ? 1 / M_PER_FT : M_PER_FT;
  return {
    ...p,
    units: to,
    types: p.types.map((t) => typeInUnits(t, p.units, to)),
    measurements: p.measurements.map((m) => (m.ceilingHeight ? { ...m, ceilingHeight: Math.round(m.ceilingHeight * f * 1000) / 1000 } : m)),
  };
}
