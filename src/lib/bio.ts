// Tidies up texts from Wikipedia and looks for years in them.
// Used by the artist page.

/**
 * Wikipedia cuts pronunciations and the like out of its short texts and can leave
 * "Thom Yorke ; brothers" or "( singer)" behind.
 */
export function cleanText(text: string): string {
  return text
    .replace(/\(\s*[,;:]\s*/g, "(") // "(; born 1960)"
    .replace(/[,;:]\s*\)/g, ")")
    .replace(/\(\s+/g, "(")
    .replace(/\s*\(\s*\)/g, "") // "Name () is"
    .replace(/[^\S\n]+(?=[,;)]|[.:](?:\s|$))/g, "") // not ".38 Special" or "!!!"
    .replace(/,(?:\s*,)+/g, ",")
    .replace(/[^\S\n]{2,}/g, " ")
    .trim();
}

// The word and a year in the same sentence. "1990s" is no year.
const PERSON = {
  begin: /\bborn\b[^.]{0,140}?\b(?:18|19|20)\d\d\b(?!s)/i,
  end: /\b(?:died|death|killed)\b[^.]{0,140}?\b(?:18|19|20)\d\d\b(?!s)/i,
};
const GROUP = {
  begin: /\b(?:formed|founded|established|originated)\b[^.]{0,140}?\b(?:18|19|20)\d\d\b(?!s)/i,
  end: /\b(?:disbanded|dissolved|broke up|broken up|split|hiatus)\b[^.]{0,140}?\b(?:18|19|20)\d\d\b(?!s)/i,
};

type Life = { group: boolean; begin?: number | undefined; end?: number | undefined };

/** Whether the text itself says when the artist was born or formed, and when it ended, or has our year in it anyway. */
export function saysYears(text: string, { group, begin, end }: Life) {
  const test = group ? GROUP : PERSON;
  const years = new Set(text.match(/\d+/g));
  return {
    begin: test.begin.test(text) || years.has(String(begin)),
    end: test.end.test(text) || years.has(String(end)),
  };
}
