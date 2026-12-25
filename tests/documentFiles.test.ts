import { describe, expect, it } from 'vitest';
import { documentToMarkdown, documentToText, safeFilename } from '../src/documentFiles';

const doc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Project brief' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'A ' }, { type: 'text', text: 'bold', marks: [{ type: 'bold' }] }, { type: 'text', text: ' and ' }, { type: 'text', text: 'italic', marks: [{ type: 'italic' }] }] },
    { type: 'orderedList', attrs: { start: 3 }, content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First' }] }, { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nested' }] }] }] }] }] },
  ],
};

describe('document export serializers', () => {
  it('preserves heading, emphasis, and nested lists in Markdown', () => {
    expect(documentToMarkdown(doc)).toBe('## Project brief\n\nA **bold** and *italic*\n\n3. First\n   - Nested');
  });
  it('preserves text and lists without markup in TXT', () => {
    expect(documentToText(doc)).toBe('Project brief\n\nA bold and italic\n\n3. First\n   - Nested');
  });
  it('escapes literal Markdown punctuation', () => {
    expect(documentToMarkdown({ type: 'text', text: '*literal* [text]' })).toBe('\\*literal\\* \\[text\\]');
  });
  it('handles malformed or empty content without throwing', () => {
    expect(documentToText(null)).toBe('');
    expect(documentToMarkdown({ type: 'doc', content: [] })).toBe('');
  });
  it('normalizes the downloaded filename', () => {
    expect(safeFilename('Project: Alpha / Brief?', 'txt')).toBe('Project_ Alpha _ Brief_.txt');
    expect(safeFilename('   ', 'md')).toBe('Untitled document.md');
  });
});
