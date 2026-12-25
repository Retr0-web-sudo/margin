import { useEditor, EditorContent, type Editor as TiptapEditor } from '@tiptap/react';
import type { ReactNode } from 'react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import {
  IconList,
  IconListOrdered,
  IconRedo,
  IconUndo,
} from './icons';

type Props = {
  initialContent: Record<string, unknown>;
  onChange: (json: Record<string, unknown>) => void;
};

function styleValue(editor: TiptapEditor): string {
  if (editor.isActive('heading', { level: 1 })) return 'h1';
  if (editor.isActive('heading', { level: 2 })) return 'h2';
  return 'p';
}

export default function Editor({ initialContent, onChange }: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({ placeholder: 'Start writing…' }),
    ],
    content: initialContent,
    editorProps: {
      attributes: {
        class: 'paper-body',
        'aria-label': 'Document content',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: e }) => {
      onChange(e.getJSON() as Record<string, unknown>);
    },
  });

  if (!editor) {
    return <div className="paper-body" role="status">Loading editor…</div>;
  }

  const onStyleChange = (value: string) => {
    const chain = editor.chain().focus();
    if (value === 'h1') chain.toggleHeading({ level: 1 }).run();
    else if (value === 'h2') chain.toggleHeading({ level: 2 }).run();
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
      aria-pressed={active}
      disabled={disabled}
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
          disabled={!editor.can().undo()}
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
          disabled={!editor.can().redo()}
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
      </div>

      <div className="paper">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}


