const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const WORD_BLANK = '_____'

/** Blanks out a word wherever it appears (fixed-length blank, so its length stays secret too). */
export const maskWord = (text: string, word: string): string =>
  text.replace(new RegExp(escapeRegExp(word), 'gi'), WORD_BLANK)
