// Nager.Date public holidays (SPEC.md 3.4). Free, no key.
// Unsupported country or any error → [] (the HOLIDAY rule is then skipped).

import type { Holiday } from "../types";

const cache = new Map<string, Holiday[]>();

export async function getHolidays(countryCode: string, years: number[]): Promise<Holiday[]> {
  if (!countryCode) return [];
  const all: Holiday[] = [];
  for (const year of [...new Set(years)]) {
    const key = `${year}-${countryCode}`;
    if (!cache.has(key)) {
      try {
        const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`, {
          signal: AbortSignal.timeout(8000),
        });
        const data = res.ok ? ((await res.json()) as { date: string; name: string; localName: string }[]) : [];
        cache.set(key, Array.isArray(data) ? data.map(({ date, name, localName }) => ({ date, name, localName })) : []);
      } catch {
        cache.set(key, []);
      }
    }
    all.push(...cache.get(key)!);
  }
  return all;
}
