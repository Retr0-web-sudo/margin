import type { DocSummary } from './types';

export type DocumentOrder = 'recent' | 'title' | 'owner';
const normalize = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Search only documents already authorized by the server; never fetch hidden documents. */
export function queryDocuments(documents: DocSummary[], query: string, order: DocumentOrder): DocSummary[] {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const matches = documents.filter(doc => {
    const searchable = normalize(`${doc.title} ${doc.owner.name}`);
    return terms.every(term => searchable.includes(term));
  });
  return matches.sort((a, b) => {
    if (order === 'title') return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id);
    if (order === 'owner') return a.owner.name.localeCompare(b.owner.name, undefined, { sensitivity: 'base' }) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
    return (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0) || a.id.localeCompare(b.id);
  });
}
