import { Extension } from '@tiptap/react';

export const PAPER_SIZES = ['a4', 'letter', 'a5'] as const;
export const FONT_FAMILIES = ['serif', 'sans', 'mono', 'arial', 'times'] as const;
export const FONT_SIZES = [14, 16, 17, 18, 20, 24] as const;
export type PaperSize = typeof PAPER_SIZES[number];
export type FontFamily = typeof FONT_FAMILIES[number];
export type FontSize = typeof FONT_SIZES[number];

export function documentLayout(attrs: Record<string, unknown>) {
  return {
    paperSize: PAPER_SIZES.includes(attrs.paperSize as PaperSize) ? attrs.paperSize as PaperSize : 'a4',
    fontFamily: FONT_FAMILIES.includes(attrs.fontFamily as FontFamily) ? attrs.fontFamily as FontFamily : 'serif',
    fontSize: FONT_SIZES.includes(attrs.fontSize as FontSize) ? attrs.fontSize as FontSize : 17,
  } as const;
}

/** Document-wide preferences travel alongside regular Tiptap JSON. Existing docs get defaults. */
export const DocumentLayout = Extension.create({
  name: 'documentLayout',
  addGlobalAttributes() {
    return [{
      types: ['doc'],
      attributes: {
        paperSize: { default: 'a4', rendered: false },
        fontFamily: { default: 'serif', rendered: false },
        fontSize: { default: 17, rendered: false },
      },
    }];
  },
});
