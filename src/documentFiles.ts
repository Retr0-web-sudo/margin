/** Pure serializers for Margin's editor JSON, plus browser-only downloads. */
export type ExportFormat = 'txt' | 'md' | 'pdf';
export type ExportOptions = { paperSize?: 'A4' | 'Letter' | 'A5'; fontFamily?: string; fontSize?: number };
type Mark = { type?: string; attrs?: Record<string, unknown> };
type Node = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: Mark[]; content?: Node[] };

function node(value: unknown): Node {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Node : {};
}
function children(n: Node): Node[] { return Array.isArray(n.content) ? n.content.map(node) : []; }
function marks(n: Node): Mark[] { return Array.isArray(n.marks) ? n.marks.filter(m => m && typeof m === 'object') : []; }
function text(n: Node): string { return typeof n.text === 'string' ? n.text : ''; }
function intAttr(n: Node, key: string, fallback: number, min: number, max: number): number {
  const v = n.attrs?.[key];
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? v : fallback;
}
function escapeMarkdown(s: string): string {
  // Escape Markdown syntax but leave ordinary whitespace/Unicode untouched.
  return s.replace(/[\\`*_{}\[\]<>#+.!|~-]/g, '\\$&');
}
function inline(n: Node, markdown: boolean): string {
  if (n.type === 'hardBreak') return markdown ? '  \n' : '\n';
  if (n.type !== 'text') return children(n).map(c => inline(c, markdown)).join('');
  let value = markdown ? escapeMarkdown(text(n)) : text(n);
  if (!markdown || !value) return value;
  const active = new Set(marks(n).map(m => m.type));
  if (active.has('code')) {
    const raw = text(n);
    const longest = Math.max(0, ...Array.from(raw.matchAll(/`+/g), m => m[0].length));
    const fence = '`'.repeat(longest + 1);
    return `${fence}${raw.startsWith('`') || raw.endsWith('`') ? ` ${raw} ` : raw}${fence}`;
  }
  if (active.has('underline')) value = `<u>${value}</u>`;
  if (active.has('strike')) value = `~~${value}~~`;
  if (active.has('italic')) value = `*${value}*`;
  if (active.has('bold')) value = `**${value}**`;
  return value;
}
function block(n: Node, markdown: boolean): string {
  switch (n.type) {
    case 'doc': return children(n).map(c => block(c, markdown)).join('\n\n');
    case 'heading': return `${markdown ? '#'.repeat(intAttr(n, 'level', 1, 1, 6)) + ' ' : ''}${children(n).map(c => inline(c, markdown)).join('')}`;
    case 'paragraph': return children(n).map(c => inline(c, markdown)).join('');
    case 'orderedList':
    case 'bulletList': {
      const start = intAttr(n, 'start', 1, 1, 1000000);
      return children(n).map((item, index) => {
        const marker = n.type === 'orderedList' ? `${start + index}. ` : '- ';
        const lines = block(item, markdown).split('\n');
        return marker + (lines.shift() ?? '') + lines.map(l => `\n${' '.repeat(marker.length)}${l}`).join('');
      }).join('\n');
    }
    case 'listItem': return children(n).map(c => block(c, markdown)).join('\n');
    case 'blockquote': {
      const quote = children(n).map(c => block(c, markdown)).join('\n\n');
      return quote.split('\n').map(line => `${markdown ? '> ' : ''}${line}`).join('\n');
    }
    case 'codeBlock': {
      const code = children(n).map(c => inline(c, false)).join('');
      if (!markdown) return code;
      const longest = Math.max(2, ...Array.from(code.matchAll(/`+/g), m => m[0].length));
      const fence = '`'.repeat(longest + 1);
      return `${fence}\n${code}\n${fence}`;
    }
    case 'horizontalRule': return markdown ? '---' : '—';
    default: return inline(n, markdown);
  }
}
export function documentToText(content: unknown): string { return block(node(content), false); }
export function documentToMarkdown(content: unknown): string { return block(node(content), true); }
export function safeFilename(title: string, extension: 'txt' | 'md'): string {
  const clean = title.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 100);
  return `${clean || 'Untitled document'}.${extension}`;
}
function downloadText(title: string, content: unknown, format: 'txt' | 'md'): void {
  const value = format === 'md' ? documentToMarkdown(content) : documentToText(content);
  const blob = new Blob([value], { type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename(title, format);
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const FONT_FAMILIES: Record<string, string> = {
  'Georgia': 'Georgia, serif', 'Times New Roman': '"Times New Roman", serif',
  'Arial': 'Arial, sans-serif', 'Courier New': '"Courier New", monospace',
  'serif': 'Georgia, serif', 'sans-serif': 'Arial, sans-serif', 'monospace': '"Courier New", monospace',
  'Inter': 'Inter, Arial, sans-serif', 'Verdana': 'Verdana, sans-serif',
};
function fontFamily(value: unknown): string | null {
  return typeof value === 'string' && Object.hasOwn(FONT_FAMILIES, value) ? FONT_FAMILIES[value]! : null;
}
function fontSize(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?(?:px|pt)?$/.test(value) ? Number.parseFloat(value) : NaN;
  return Number.isFinite(n) && n >= 8 && n <= 96 ? n : null;
}
function renderNode(doc: Document, n: Node): globalThis.Node {
  if (n.type === 'text') {
    let child: globalThis.Node = doc.createTextNode(text(n));
    for (const mark of marks(n)) {
      const tag = ({ bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code', textStyle: 'span' } as Record<string, string>)[String(mark.type)];
      if (!tag) continue;
      const el = doc.createElement(tag);
      if (mark.type === 'textStyle') {
        const family = fontFamily(mark.attrs?.fontFamily);
        if (family) el.style.fontFamily = family;
        const size = fontSize(mark.attrs?.fontSize);
        if (size !== null) {
          const unit = typeof mark.attrs?.fontSize === 'string' && mark.attrs.fontSize.endsWith('pt') ? 'pt' : 'px';
          el.style.fontSize = `${size}${unit}`;
        }
      }
      el.append(child);
      child = el;
    }
    return child;
  }
  const tag = n.type === 'heading' ? `h${intAttr(n, 'level', 1, 1, 6)}` :
    ({ doc: 'article', paragraph: 'p', bulletList: 'ul', orderedList: 'ol', listItem: 'li', blockquote: 'blockquote', codeBlock: 'pre', hardBreak: 'br', horizontalRule: 'hr' } as Record<string, string>)[String(n.type)] || 'span';
  const el = doc.createElement(tag);
  if (tag === 'ol') el.setAttribute('start', String(intAttr(n, 'start', 1, 1, 1000000)));
  for (const c of children(n)) el.append(renderNode(doc, c));
  if (tag === 'p' && el.childNodes.length === 0) el.append(doc.createElement('br'));
  return el;
}

/** Print exact editable content through the browser; choose Save as PDF in its dialog. */
export function printDocument(title: string, content: unknown, options: ExportOptions = {}): void {
  const pageSize = options.paperSize === 'Letter' || options.paperSize === 'A5' ? options.paperSize : 'A4';
  const font = fontFamily(options.fontFamily) ?? FONT_FAMILIES.Georgia!;
  const size = fontSize(options.fontSize) ?? 12;
  const popup = window.open('', '_blank', 'popup,width=850,height=1000');
  if (!popup) throw new Error('Allow pop-ups for Margin to print or save as PDF.');
  popup.opener = null;
  const doc = popup.document;
  doc.title = title.trim() || 'Untitled document';
  const style = doc.createElement('style');
  // All inserted CSS comes from a fixed allowlist or validated numeric bounds.
  style.textContent = `@page { size: ${pageSize}; margin: 18mm; } body { margin: 0 auto; padding: 18mm; max-width: 190mm; color: #101827; font-family: ${font}; font-size: ${size}pt; line-height: 1.6; overflow-wrap: anywhere; } h1,h2,h3 {line-height:1.25; margin:1em 0 .5em; break-after:avoid;} p {margin:0 0 .65em;} ul,ol {padding-left:1.8em;} blockquote{border-left:2px solid #bbc3cf;padding-left:1em;margin-left:0;} pre{white-space:pre-wrap;} hr{border:0;border-top:1px solid #bbc3cf;} @media print {body{margin:0;padding:0;max-width:none;} .print-action{display:none;}}`;
  doc.head.append(style);
  doc.body.append(renderNode(doc, node(content)));
  const action = doc.createElement('button');
  action.className = 'print-action';
  action.textContent = 'Print / Save as PDF';
  action.addEventListener('click', () => popup.print());
  doc.body.prepend(action);
  popup.focus();
  popup.print();
}

export async function downloadDocument(title: string, content: unknown, format: ExportFormat, options?: ExportOptions): Promise<void> {
  if (format === 'pdf') printDocument(title, content, options);
  else downloadText(title, content, format);
}
