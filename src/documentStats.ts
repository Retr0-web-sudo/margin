/** Count actual editor text: no markup, list bullets or fabricated words. */
export function documentStats(text: string): { words: number; characters: number } {
  if (typeof Intl.Segmenter === 'function') {
    let words = 0;
    let characters = 0;
    for (const segment of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) if (segment.isWordLike) ++words;
    for (const _ of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) ++characters;
    return { words, characters };
  }
  return { words: (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? []).length, characters: Array.from(text).length };
}
