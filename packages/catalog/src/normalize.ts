const transliteration: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function normalizeSearch(value: string): string {
  return value
    .toLocaleLowerCase('ru-RU')
    .replace(/[х×*]/g, 'x')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\s*x\s*/g, 'x')
    .replace(/\s*-\s*/g, '-')
    .trim();
}

export function createSlug(value: string): string {
  return normalizeSearch(value)
    .split('')
    .map((character) => transliteration[character] ?? character)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 88)
    .replace(/-+$/g, '');
}

export function compactText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
