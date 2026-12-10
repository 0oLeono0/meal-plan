interface SearchEntry {
  readonly name: string;
  readonly terms: readonly string[];
}

function normalize(value: string) {
  return value.normalize('NFC').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
}

export function findSearchMatches<T extends SearchEntry>(entries: readonly T[], query: string): T[] {
  const term = normalize(query).replace(/\s+/g, ' ');
  if (!term) return [];
  const words = term.split(' ');
  const matches: { entry: T; rank: number }[] = [];

  for (const entry of entries) {
    const name = normalize(entry.name);
    if (name === term) matches.push({ entry, rank: 0 });
    else if (words.every(word => name.includes(word))) matches.push({ entry, rank: 1 });
    else {
      const terms = entry.terms.map(normalize);
      if (words.every(word => name.includes(word) || terms.some(value => value.includes(word)))) {
        matches.push({ entry, rank: 2 });
      }
    }
  }
  return matches.sort((a, b) => a.rank - b.rank || a.entry.name.localeCompare(b.entry.name, 'ru')).map(({ entry }) => entry);
}
