import type { Spot } from './types';
import { categoryLabel, statusLabel } from './types';
import { overall, scoreNumber } from './scoring';

export const CSV_HEADER = ['Name', 'Status', 'Category', 'Overall', 'Flavor', 'Texture', 'Visual Appeal', 'Value', 'Price', 'Pros', 'Cons', 'Date Rated'];

export function escapeCsv(f: string): string {
  return /[",\r\n]/.test(f) ? '"' + f.replace(/"/g, '""') + '"' : f;
}

const statusOrder = { PLAN_TO_TRY: 0, TRIED: 1 } as const;

function ymd(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/** Same columns and order as the Android CSV export (without the BOM). */
export function buildCsv(spots: Spot[]): string {
  const rows = [...spots].sort((a, b) =>
    (statusOrder[a.status] - statusOrder[b.status]) || ((overall(b) ?? -1) - (overall(a) ?? -1)) ||
    a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  let out = CSV_HEADER.join(',') + '\r\n';
  for (const s of rows) {
    const o = overall(s);
    const row = [s.name, statusLabel(s.status), categoryLabel(s.category), o == null ? '' : scoreNumber(o),
      s.flavor?.toString() ?? '', s.texture?.toString() ?? '', s.visualAppeal?.toString() ?? '', s.value?.toString() ?? '',
      s.price, s.pros.join('; '), s.cons.join('; '), s.ratedAt == null ? '' : ymd(s.ratedAt)];
    out += row.map(escapeCsv).join(',') + '\r\n';
  }
  return out;
}
