import { describe, expect, it } from 'vitest';
import { defaultTypes, newProject } from '../src/model';
import { itemInUnits, projectInUnits, typeInUnits, withUnitLabels } from '../src/units';

describe('item units follow the project units', () => {
  it('relabels lengths and areas, leaving the formula', () => {
    expect(itemInUnits({ unit: 'ft', formula: 'L' }, 'metric')).toEqual({ unit: 'm', formula: 'L' });
    expect(itemInUnits({ unit: 'SF', formula: 'L * H' }, 'metric')).toEqual({ unit: 'm²', formula: 'L * H' });
    expect(itemInUnits({ unit: 'ft²', formula: 'A' }, 'metric')).toEqual({ unit: 'm²', formula: 'A' });
    expect(itemInUnits({ unit: 'LF', formula: '2 * L' }, 'metric')).toEqual({ unit: 'm', formula: '2 * L' });
    expect(itemInUnits({ unit: 'm²', formula: 'A' }, 'imperial')).toEqual({ unit: 'SF', formula: 'A' });
    expect(itemInUnits({ unit: 'm', formula: 'P' }, 'imperial')).toEqual({ unit: 'ft', formula: 'P' });
  });

  it('leaves counts, materials and labels already right alone', () => {
    for (const unit of ['ea', 'EA', 'sheets', 'L', 'gal', 'kg', 'm²'])
      expect(itemInUnits({ unit, formula: 'N' }, 'metric')).toEqual({ unit, formula: 'N' });
  });

  it('moves volumes between cubic yards and cubic metres', () => {
    expect(itemInUnits({ unit: 'CY', formula: 'A * T / 27 * 1.05' }, 'metric')).toEqual({ unit: 'm³', formula: 'A * T * 1.05' });
    expect(itemInUnits({ unit: 'CY', formula: '(L * W * D) / 27' }, 'metric')).toEqual({ unit: 'm³', formula: 'L * W * D' });
    expect(itemInUnits({ unit: 'm³', formula: 'A * T * 1.05' }, 'imperial')).toEqual({ unit: 'CY', formula: '(A * T * 1.05) / 27' });
    // Round trip lands where it started.
    const back = itemInUnits(itemInUnits({ unit: 'm³', formula: 'L * W * D' }, 'imperial'), 'metric');
    expect(back).toEqual({ unit: 'm³', formula: 'L * W * D' });
    // No single "/ 27" to take out: left for the estimator rather than guessed.
    expect(itemInUnits({ unit: 'CY', formula: 'A * 0.5' }, 'metric')).toEqual({ unit: 'CY', formula: 'A * 0.5' });
  });

  it('converts a type between systems: sizes and labels', () => {
    const [wall] = defaultTypes('imperial');
    const metric = typeInUnits(wall, 'imperial', 'metric');
    expect(metric.height).toBeCloseTo(wall.height * 0.3048, 3);
    expect(metric.items.map((i) => i.unit)).not.toContain('ft');
    expect(metric.items.map((i) => i.unit)).not.toContain('SF');
  });

  it('repairs a metric project holding imperial types, without touching anything else', () => {
    const p = { ...newProject('metric'), types: defaultTypes('imperial') };
    const fixed = withUnitLabels(p);
    expect(fixed).not.toBe(p);
    expect(fixed.types.flatMap((t) => t.items.map((i) => i.unit)).filter((u) => u === 'ft' || u === 'SF')).toEqual([]);
    expect(fixed.types.map((t) => t.height)).toEqual(p.types.map((t) => t.height));
    const clean = { ...newProject('metric'), types: defaultTypes('metric') };
    expect(withUnitLabels(clean)).toBe(clean);
  });

  it('switches a whole project: types and the room ceiling heights from finish schedules', () => {
    const p = { ...newProject('imperial'), types: defaultTypes('imperial') };
    const room = { id: 'r', sheetId: 's', typeId: p.types[0].id, points: [], holes: [], ceilingHeight: 9 } as unknown as (typeof p.measurements)[number];
    const plain = { ...room, id: 'q', ceilingHeight: undefined };
    const q = projectInUnits({ ...p, measurements: [room, plain] }, 'metric');
    expect(q.units).toBe('metric');
    expect(q.measurements[0].ceilingHeight).toBeCloseTo(2.743, 3);
    expect(q.measurements[0].points).toBe(room.points);
    expect(q.measurements[1]).toBe(plain);
    expect(q.types[0].height).toBeCloseTo(p.types[0].height * 0.3048, 3);
    const back = projectInUnits(q, 'imperial');
    expect(back.measurements[0].ceilingHeight).toBeCloseTo(9, 2);
    expect(projectInUnits(back, 'imperial')).toBe(back);
  });
});
