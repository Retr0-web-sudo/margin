import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { DocumentLayout, FONT_FAMILIES, FONT_SIZES, PAPER_SIZES } from '../src/components/documentLayout.js';

// Match the actual editing schema. Bound depth before ProseMirror decodes JSON.
const schema = getSchema([StarterKit.configure({ heading: { levels: [1, 2, 3] } }), Underline, DocumentLayout]);
const MAX_DEPTH = 64;
const MAX_NODES = 25_000;
const MAX_JSON_BYTES = 1536 * 1024;
const invalidText = /[\u0000\p{Cs}]/u;

function validAttrs(type: string, attrs: unknown): boolean {
  if (attrs === undefined) return true;
  if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) return false;
  const allowed = schema.nodes[type]?.spec.attrs ?? {};
  for (const [key, val] of Object.entries(attrs)) {
    if (!Object.hasOwn(allowed, key)) return false;
    if (type === 'doc') {
      if (key === 'paperSize' && !PAPER_SIZES.some(size => size === val)) return false;
      if (key === 'fontFamily' && !FONT_FAMILIES.some(family => family === val)) return false;
      if (key === 'fontSize' && !FONT_SIZES.some(size => size === val)) return false;
    } else if (type === 'heading' && (!Number.isInteger(val) || val < 1 || val > 3)) return false;
    else if (type === 'orderedList') {
      if (key === 'start' && (!Number.isInteger(val) || val < 1 || val > 1_000_000)) return false;
      if (key === 'type' && val !== null && !['1', 'a', 'A', 'i', 'I'].includes(val)) return false;
    } else if (type === 'codeBlock' && val !== null && (typeof val !== 'string' || val.length > 80 || invalidText.test(val))) return false;
  }
  return true;
}

export function isDocContent(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || (value as Record<string, unknown>).type !== 'doc') return false;
  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  let count = 0;
  while (stack.length) {
    const { value: node, depth } = stack.pop()!;
    if (!node || typeof node !== 'object' || Array.isArray(node) || depth > MAX_DEPTH || ++count > MAX_NODES) return false;
    const n = node as Record<string, unknown>;
    if (typeof n.type !== 'string' || !Object.hasOwn(schema.nodes, n.type)) return false;
    if (Object.keys(n).some(key => !['type', 'attrs', 'marks', 'content', 'text'].includes(key))) return false;
    if (!validAttrs(n.type, n.attrs)) return false;
    if (n.type === 'text' ? typeof n.text !== 'string' || invalidText.test(n.text) || !n.text : n.text !== undefined) return false;
    if (n.content !== undefined) {
      if (!Array.isArray(n.content)) return false;
      for (const child of n.content) stack.push({ value: child, depth: depth + 1 });
    }
    if (n.marks !== undefined) {
      if (!Array.isArray(n.marks) || n.marks.length > Object.keys(schema.marks).length) return false;
      for (const mark of n.marks) {
        if (!mark || typeof mark !== 'object' || Array.isArray(mark) || typeof mark.type !== 'string' || !Object.hasOwn(schema.marks, mark.type)) return false;
        if (Object.keys(mark).some(key => !['type', 'attrs'].includes(key))) return false;
        if (mark.attrs !== undefined && (!mark.attrs || typeof mark.attrs !== 'object' || Array.isArray(mark.attrs) || Object.keys(mark.attrs).length !== 0)) return false;
      }
    }
  }
  try {
    if (Buffer.byteLength(JSON.stringify(value), 'utf8') > MAX_JSON_BYTES) return false;
    schema.nodeFromJSON(value).check();
    return true;
  } catch { return false; }
}
