import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import Editor from '../components/Editor';
import ShareDialog from '../components/ShareDialog';
import { IconAlert, IconBack, IconCheck, IconPencil } from '../components/icons';
import { useSession } from '../App';
import type { DocDetail, SaveState } from '../types';
import { errorMessage, initials } from '../utils';

const AUTOSAVE_DELAY = 800;

export default function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, switchAccount } = useSession();

  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [shareOpen, setShareOpen] = useState(false);
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);

  const contentRef = useRef<Record<string, unknown> | null>(null);
  const dirtyRef = useRef(false);
  const editCounterRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const flush = useCallback(async (): Promise<boolean> => {
    if (!id || contentRef.current === null) return false;
    const seenEdits = editCounterRef.current;
    dirtyRef.current = false;
    setSaveState('saving');
    try {
      await api.updateDocument(id, { content: contentRef.current });
      if (editCounterRef.current === seenEdits) {
        setSaveState('saved');
      } else {
        dirtyRef.current = true;
        setSaveState('saving');
      }
      return true;
    } catch {
      if (editCounterRef.current === seenEdits) setSaveState('error');
      return false;
    }
  }, [id]);

  const scheduleSave = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void flush();
    }, AUTOSAVE_DELAY);
  }, [flush]);

  // Load document
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setDoc(null);
    setLoadError(null);
    setSaveState('saved');
    api
      .getDocument(id)
      .then((r) => {
        if (cancelled) return;
        setDoc(r.document);
        contentRef.current = r.document.content;
        dirtyRef.current = false;
      })
      .catch((err) => {
        if (cancelled) return;
        const status = err instanceof ApiError ? err.status : 0;
        setLoadError({ status, message: errorMessage(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Flush pending edits before leaving the page
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (dirtyRef.current && id && contentRef.current !== null) {
        void fetch(`/api/documents/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: contentRef.current }),
          keepalive: true,
        }).catch(() => undefined);
      }
    };
  }, [id]);

  function handleContentChange(json: Record<string, unknown>) {
    contentRef.current = json;
    editCounterRef.current += 1;
    dirtyRef.current = true;
    setSaveState('saving');
    scheduleSave();
  }

  function startTitleEdit() {
    if (!doc) return;
    setTitleValue(doc.title);
    setTitleError(null);
    setTitleEditing(true);
  }

  async function commitTitle() {
    if (!doc) return;
    const title = titleValue.trim();
    if (!title || title.length > 200) {
      setTitleError('Title must be 1-200 characters.');
      return;
    }
    if (title === doc.title) {
      setTitleEditing(false);
      return;
    }
    try {
      await api.updateDocument(doc.id, { title });
      setDoc({ ...doc, title });
      setTitleEditing(false);
    } catch (err) {
      setTitleError(errorMessage(err));
    }
  }

  if (loadError) {
    return (
      <div className="app-shell single">
        <main className="main center">
          <div className="load-error">
            <span className="empty-icon">
              <IconAlert width={22} height={22} />
            </span>
            <h1>
              {loadError.status === 403
                ? 'No access to this document'
                : loadError.status === 404
                  ? 'Document not found'
                  : 'Could not load document'}
            </h1>
            <p>{loadError.message}</p>
            <button className="btn btn-primary" onClick={() => navigate('/documents')}>
              <IconBack width={16} height={16} /> Back to documents
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (!doc || !user) {
    return (
      <div className="app-shell single">
        <main className="main center" role="status">
          <p className="muted">Loading document…</p>
        </main>
      </div>
    );
  }

  const isOwner = doc.role === 'owner';

  return (
    <div className="app-shell single">
      <header className="ed-header">
        <div className="ed-left">
          <button className="crumb" onClick={() => navigate('/documents')}>
            <IconBack width={16} height={16} /> Documents
          </button>
          <span className="crumb-sep" aria-hidden="true">
            /
          </span>
          {titleEditing ? (
            <span className="title-edit">
              <input
                autoFocus
                className="title-input"
                value={titleValue}
                aria-label="Document title"
                aria-invalid={titleError ? 'true' : undefined}
                onChange={(e) => {
                  setTitleValue(e.target.value);
                  setTitleError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitTitle();
                  if (e.key === 'Escape') setTitleEditing(false);
                }}
                onBlur={() => void commitTitle()}
              />
              {titleError && <span className="field-error below">{titleError}</span>}
            </span>
          ) : (
            <button className="ed-title" onClick={startTitleEdit} title="Rename document">
              <span className="ed-title-text">{doc.title}</span>
              <IconPencil width={14} height={14} className="ed-title-pencil" />
            </button>
          )}
          <span className={`badge ${isOwner ? 'owned' : 'shared'}`}>
            {isOwner ? 'Owned' : 'Shared'}
          </span>
        </div>

        <div className="ed-right">
          <span
            className={`save-state ${saveState}`}
            aria-live="polite"
            role={saveState === 'error' ? 'alert' : 'status'}
          >
            {saveState === 'saved' && (
              <>
                <span className="save-check" aria-hidden="true">
                  <IconCheck width={13} height={13} />
                </span>
                Saved
              </>
            )}
            {saveState === 'saving' && <>Saving…</>}
            {saveState === 'error' && (
              <button className="save-retry" onClick={() => void flush()}>
                <IconAlert width={14} height={14} /> Not saved — Retry
              </button>
            )}
          </span>
          <button className="btn btn-primary" onClick={() => setShareOpen(true)}>
            Share
          </button>
          <span className="avatar" title={user.name}>
            {initials(user.name)}
          </span>
        </div>
      </header>

      <Editor
        key={doc.id}
        initialContent={doc.content}
        onChange={handleContentChange}
      />

      <footer className="ed-foot">Editing • Demo workspace</footer>

      {shareOpen && (
        <ShareDialog
          docId={doc.id}
          docTitle={doc.title}
          isOwner={isOwner}
          currentUser={user}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
