import { describe, expect, it } from 'vitest';
import { queryDocuments } from '../src/libraryQuery';
import type { DocSummary } from '../src/types';
import { documentStats } from '../src/documentStats';
const docs: DocSummary[] = [
  { id: '1', title: 'Zebra', owner: { id: 'x', name: 'José', email: 'x@example.test' }, access: 'shared', updatedAt: '2026-12-25T01:00:00Z' },
  { id: '2', title: 'Alpha', owner: { id: 'y', name: 'Ada', email: 'y@example.test' }, access: 'owned', updatedAt: '2026-12-25T00:00:00Z' },
];
describe('library search and sort', () => {
  it('matches normalized multi-term title and owner without mutating source', () => {
    expect(queryDocuments(docs, 'JOSE zebra', 'recent').map(d => d.id)).toEqual(['1']);
    expect(queryDocuments(docs, 'absent', 'title')).toEqual([]);
    expect(queryDocuments(docs, '', 'title').map(d => d.id)).toEqual(['2', '1']);
    expect(queryDocuments(docs, '', 'owner').map(d => d.id)).toEqual(['2', '1']);
    expect(queryDocuments(docs, '', 'recent').map(d => d.id)).toEqual(['1', '2']);
    expect(docs.map(d => d.id)).toEqual(['1', '2']);
  });
});
describe('editor counts', () => {
  it('counts words and graphemes without markup; empty/punctuation does not add words', () => {
    expect(documentStats('')).toEqual({ words: 0, characters: 0 });
    expect(documentStats('Hi there!')).toEqual({ words: 2, characters: 9 });
    expect(documentStats('...')).toEqual({ words: 0, characters: 3 });
    expect(documentStats('e\u0301 🙂').characters).toBe(3);
  });
});
