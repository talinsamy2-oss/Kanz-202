const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;
const COMMON_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ك', 'ل'];
const COMMON_SUFFIXES = ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ية', 'ي', 'ه', 'ة'];
const STOP_WORDS = new Set(['في', 'من', 'الى', 'على', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'ما', 'هي', 'هو', 'كيف', 'اين', 'هل', 'لي', 'عن']);

export function normalizeArabic(text: string): string {
  return text
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ة]/g, 'ه')
    .replace(/[ى]/g, 'ي')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function stemArabicWord(word: string): string {
  let stem = normalizeArabic(word);
  if (stem.length <= 3) return stem;
  const prefix = COMMON_PREFIXES.find((candidate) => stem.startsWith(candidate) && stem.length - candidate.length >= 3);
  if (prefix) stem = stem.slice(prefix.length);
  const suffix = COMMON_SUFFIXES.find((candidate) => stem.endsWith(candidate) && stem.length - candidate.length >= 3);
  if (suffix) stem = stem.slice(0, -suffix.length);
  return stem;
}

export function tokenizeAndStem(text: string): string[] {
  return normalizeArabic(text)
    .split(' ')
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
    .map(stemArabicWord);
}

export function levenshteinDistance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const previous = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1));
      diagonal = previous;
    }
  }
  return row[right.length];
}

export function isFuzzyMatch(tokenA: string, tokenB: string): boolean {
  if (tokenA === tokenB) return true;
  if (tokenA.length < 4 || tokenB.length < 4) return false;
  return levenshteinDistance(tokenA, tokenB) <= (Math.max(tokenA.length, tokenB.length) >= 6 ? 2 : 1);
}