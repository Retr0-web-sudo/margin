import { useEditor, EditorContent, type Editor as TiptapEditor } from '@tiptap/react';
import { useEffect, useMemo, useState, type ReactNode, type CSSProperties } from 'react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { DocumentLayout, documentLayout, PAPER_SIZES, FONT_FAMILIES, FONT_SIZES } from './documentLayout';
import { downloadDocument, type ExportFormat } from '../documentFiles';
import { documentStats } from '../documentStats';
import {
  IconList,
  IconListOrdered,
  IconRedo,
  IconUndo,
} from './icons';

type Props = {
  initialContent: Record<string, unknown>;
  documentTitle: string;
  readOnly?: boolean;
  onChange: (json: Record<string, unknown>) => void;
};

function styleValue(editor: TiptapEditor): string {
  if (editor.isActive('heading', { level: 1 })) return 'h1';
  if (editor.isActive('heading', { level: 2 })) return 'h2';
  return 'p';
}

export default function Editor({ initialContent, documentTitle, readOnly = false, onChange }: Props) {
  const [exportError, setExportError] = useState<string | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      DocumentLayout,
      Placeholder.configure({ placeholder: 'Start writing…' }),
    ],
    content: initialContent,
    editable: !readOnly,
    editorProps: {
      attributes: {
        class: 'paper-body',
        'aria-label': 'Document content',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-readonly': String(readOnly),
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: e }) => {
      if (!readOnly) onChange(e.getJSON() as Record<string, unknown>);
    },
  });

  useEffect(() => {
    editor?.setEditable(!readOnly, false);
    editor?.view.dom.setAttribute('aria-readonly', String(readOnly));
  }, [editor, readOnly]);
  const editorText = editor?.getText({ blockSeparator: '\n' }) ?? '';
  const stats = useMemo(() => documentStats(editorText), [editorText]);

  if (!editor) {
    return <div className="paper-body" role="status">Loading editor…</div>;
  }

  const layout = documentLayout(editor.state.doc.attrs);
  const setLayout = (key: 'paperSize' | 'fontFamily' | 'fontSize', value: string | number) => {
    if (!readOnly && editor.state.doc.attrs[key] !== value) {
      editor.view.dispatch(editor.state.tr.setDocAttribute(key, value));
    }
  };

  function onExport(format: string) {
    if (!editor || !['txt', 'md', 'pdf'].includes(format)) return;
    setExportError(null);
    const paperSize = { a4: 'A4', letter: 'Letter', a5: 'A5' }[layout.paperSize] as 'A4' | 'Letter' | 'A5';
    const fontFamily = { serif: 'Georgia', sans: 'Arial', mono: 'Courier New', arial: 'Arial', times: 'Times New Roman' }[layout.fontFamily];
    // The editor's base text size is in CSS pixels; print uses points (96px = 72pt).
    void downloadDocument(documentTitle, editor.getJSON(), format as ExportFormat, {
      paperSize, fontFamily, fontSize: layout.fontSize * 0.75,
    }).catch((error: unknown) => {
      setExportError(error instanceof Error ? error.message : 'Could not export the document.');
    });
  }

  const onStyleChange = (value: string) => {
    if (readOnly) return;
    const chain = editor.chain().focus();
    if (value === 'h1') chain.setHeading({ level: 1 }).run();
    else if (value === 'h2') chain.setHeading({ level: 2 }).run();
    else chain.setParagraph().run();
  };

  const btn = (
    label: string,
    active: boolean,
    onClick: () => void,
    disabled: boolean,
    children: ReactNode,
    wide = false
  ) => (
    <button
      type="button"
      className={`tb-btn${active ? ' active' : ''}${wide ? ' wide' : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={readOnly || disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );

  return (
    <div className="editor">
      <div className="toolbar" role="toolbar" aria-label="Text formatting">
        <button
          type="button"
          className="tb-btn"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          disabled={readOnly || !editor.can().undo()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <IconUndo />
        </button>
        <button
          type="button"
          className="tb-btn"
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          disabled={readOnly || !editor.can().redo()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <IconRedo />
        </button>

        <span className="tb-divider" aria-hidden="true" />

        <label className="sr-only" htmlFor="tb-style">
          Text style
        </label>
        <select
          id="tb-style"
          className="tb-style"
          disabled={readOnly}
          value={styleValue(editor)}
          onChange={(e) => onStyleChange(e.target.value)}
        >
          <option value="p">Normal text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
        </select>

        <span className="tb-divider" aria-hidden="true" />

        {btn(
          'Bold',
          editor.isActive('bold'),
          () => editor.chain().focus().toggleBold().run(),
          false,
          <strong className="glyph">B</strong>
        )}
        {btn(
          'Italic',
          editor.isActive('italic'),
          () => editor.chain().focus().toggleItalic().run(),
          false,
          <em className="glyph">I</em>
        )}
        {btn(
          'Underline',
          editor.isActive('underline'),
          () => editor.chain().focus().toggleUnderline().run(),
          false,
          <span className="glyph u">U</span>
        )}

        <span className="tb-divider" aria-hidden="true" />

        {btn(
          'Bulleted list',
          editor.isActive('bulletList'),
          () => editor.chain().focus().toggleBulletList().run(),
          false,
          <IconList />
        )}
        {btn(
          'Numbered list',
          editor.isActive('orderedList'),
          () => editor.chain().focus().toggleOrderedList().run(),
          false,
          <IconListOrdered />
        )}
        <span className="tb-divider" aria-hidden="true" />
        <label className="sr-only" htmlFor="tb-paper">Paper size</label>
        <select disabled={readOnly} id="tb-paper" className="tb-style tb-layout" title="Paper size (continuous document canvas)"
          value={layout.paperSize} onChange={(e) => setLayout('paperSize', e.target.value)}>
          {PAPER_SIZES.map((size) => <option key={size} value={size}>
            {size === 'a4' ? 'A4' : size === 'letter' ? 'Letter' : 'A5'}
          </option>)}
        </select>
        <label className="sr-only" htmlFor="tb-font">Document font</label>
        <select disabled={readOnly} id="tb-font" className="tb-style tb-font" title="Document-wide typeface"
          value={layout.fontFamily} onChange={(e) => setLayout('fontFamily', e.target.value)}>
          {FONT_FAMILIES.map((family) => <option key={family} value={family}>
            {{ serif: 'Georgia', sans: 'System sans', mono: 'Monospace', arial: 'Arial', times: 'Times New Roman' }[family]}
          </option>)}
        </select>
        <label className="sr-only" htmlFor="tb-font-size">Document text size</label>
        <select disabled={readOnly} id="tb-font-size" className="tb-style tb-layout" title="Document-wide base text size"
          value={layout.fontSize} onChange={(e) => setLayout('fontSize', Number(e.target.value))}>
          {FONT_SIZES.map((size) => <option key={size} value={size}>{size} px</option>)}
        </select>
        <span className="tb-divider" aria-hidden="true" />
        <label className="sr-only" htmlFor="tb-export">Export document</label>
        <select id="tb-export" className="tb-style tb-export" value="" onChange={(e) => onExport(e.target.value)}>
          <option value="" disabled>Export…</option>
          <option value="txt">Plain text (.txt)</option>
          <option value="md">Markdown (.md)</option>
          <option value="pdf">Print / Save as PDF</option>
        </select>
      </div>
      {exportError && <p className="export-error" role="alert">{exportError}</p>}

      <div className="paper" data-paper-size={layout.paperSize} data-font={layout.fontFamily}
        style={{ '--doc-font-size': `${layout.fontSize}px` } as CSSProperties}>
        <EditorContent editor={editor} />
      </div>
      <p className="document-stats"><span>{stats.words.toLocaleString()} {stats.words === 1 ? 'word' : 'words'}</span><span>{stats.characters.toLocaleString()} {stats.characters === 1 ? 'character' : 'characters'}</span></p>
    </div>
  );
}


