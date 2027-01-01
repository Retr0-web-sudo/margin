import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import Editor from '../components/Editor';
import ShareDialog from '../components/ShareDialog';
import CommentsPanel from '../components/CommentsPanel';
import PresenceIndicator from '../components/PresenceIndicator';
import VersionHistoryDialog from '../components/VersionHistoryDialog';
import { IconAlert, IconBack, IconCheck, IconPencil } from '../components/icons';
import { useSession } from '../App';
import type { DocDetail, SaveState } from '../types';
import { errorMessage } from '../utils';
import { AutosaveQueue } from '../autosave';

const AUTOSAVE_DELAY = 800;

export default function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useSession();

  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [editorRevision, setEditorRevision] = useState(0);
  const commentsTriggerRef = useRef<HTMLButtonElement>(null);
  const historyTriggerRef = useRef<HTMLButtonElement>(null);
  const closeComments = useCallback(() => { setCommentsOpen(false); requestAnimationFrame(() => commentsTriggerRef.current?.focus()); }, []);
  const closeHistory = useCallback(() => { setHistoryOpen(false); requestAnimationFrame(() => historyTriggerRef.current?.focus()); }, []);
  const shareTriggerRef = useRef<HTMLButtonElement>(null);
  const closeShare = useCallback(() => {
    setShareOpen(false);
    requestAnimationFrame(() => shareTriggerRef.current?.focus());
  }, []);
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);

  const queueRef = useRef<AutosaveQueue | null>(null);
  const contentVersionRef = useRef<{ value: string } | null>(null);
  const timerRef = useRef<number | null>(null);
  const [leaving, setLeaving] = useState(false);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    return queueRef.current?.flush() ?? true;
  }, []);

  function scheduleSave() {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void flush();
    }, AUTOSAVE_DELAY);
  }

  // Each route owns its own serialized queue, including outstanding writes
  // when a different document is loaded.
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let queue: AutosaveQueue | null = null;
    setDoc(null);
    setLoadError(null);
    setSaveState('saved');
    setRecoveryError(null);
    setRecovering(false);
    setLeaving(false);
    setShareOpen(false);
    setCommentsOpen(false);
    setHistoryOpen(false);
    setTitleEditing(false);
    queueRef.current = null;
    contentVersionRef.current = null;
    api.getDocument(id).then((r) => {
      if (cancelled) return;
      const version = { value: r.document.contentVersion };
      contentVersionRef.current = version;
      queue = new AutosaveQueue(r.document.content, async (content, keepalive) => {
        const saved = await api.updateDocument(id, { content, baseContentVersion: version.value }, keepalive);
        if (!saved.contentVersion) throw new Error('Save response was missing the new version.');
        version.value = saved.contentVersion;
      }, (state) => {
        if (!cancelled && queueRef.current === queue) setSaveState(state);
      });
      queueRef.current = r.document.role === 'viewer' ? null : queue;
      setDoc(r.document);
    }).catch((err) => {
      if (cancelled) return;
      const status = err instanceof ApiError ? err.status : 0;
      setLoadError({ status, message: errorMessage(err) });
    });

    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!queue?.dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const pageHide = () => {
      if (queue?.dirty) void queue.flush(true);
    };
    const onVisibilityChange = () => {
      // Browser termination can interrupt queued network writes; start
      // saving on backgrounding rather than promising an unload guarantee.
      if (document.visibilityState === 'hidden' && queue?.dirty) void queue.flush(true);
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('pagehide', pageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', pageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (queue?.dirty) void queue.flush();
      if (queueRef.current === queue) queueRef.current = null;
    };
  }, [id]);

  function handleContentChange(json: Record<string, unknown>) {
    if (doc?.role === 'viewer' || !queueRef.current) return;
    queueRef.current.update(json);
    scheduleSave();
  }

  async function leaveDocument() {
    if (leaving) return;
    setLeaving(true);
    const saved = await flush();
    if (saved) navigate('/documents');
    else setLeaving(false); // keep the draft visible and retryable
  }

  async function recoverDraft() {
    const queue = queueRef.current;
    if (!doc || !queue?.conflicted || recovering) return;
    const snapshot = queue.snapshot;
    setRecovering(true);
    setRecoveryError(null);
    try {
      // The server creates a new owned document without inheriting sharing.
      // Never overwrite the changed original or discard a newer local edit.
      const suffix = ' (recovered draft)';
      const copyTitle = `${doc.title.slice(0, 200 - suffix.length)}${suffix}`;
      const copy = (await api.createDocument(copyTitle, snapshot)).document;
      if (!queue.acknowledgeRecovery(snapshot)) {
        setRecoveryError('A copy was saved, but newer local changes remain. Save another copy to preserve them.');
        return;
      }
      navigate(`/documents/${copy.id}`);
    } catch (err) { setRecoveryError(errorMessage(err)); }
    finally { setRecovering(false); }
  }

  function startTitleEdit() {
    if (!doc || doc.role === 'viewer') return;
    setTitleValue(doc.title);
    setTitleError(null);
    setTitleEditing(true);
  }

  async function commitTitle() {
    if (!doc || doc.role === 'viewer') return;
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
  const canEdit = doc.role !== 'viewer';

  return (
    <div className="app-shell single">
      <header className="ed-header">
        <div className="ed-left">
          <button className="crumb" onClick={() => void leaveDocument()} disabled={leaving || recovering}>
            <IconBack width={16} height={16} /> Documents
          </button>
          <span className="crumb-sep" aria-hidden="true">
            /
          </span>
          {canEdit && titleEditing ? (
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
          ) : canEdit ? (
            <button className="ed-title" onClick={startTitleEdit} title="Rename document">
              <span className="ed-title-text">{doc.title}</span>
              <IconPencil width={14} height={14} className="ed-title-pencil" />
            </button>
          ) : <span className="ed-title ed-title-readonly"><span className="ed-title-text">{doc.title}</span></span>}
          <span className={`badge ${isOwner ? 'owned' : 'shared'}`}>
            {isOwner ? 'Owned' : canEdit ? 'Shared' : 'View only'}
          </span>
        </div>

        <div className="ed-right">
          {canEdit && <span
            className={`save-state ${saveState}`}
            aria-live="polite"
            role={saveState === 'error' || saveState === 'conflict' ? 'alert' : 'status'}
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
            {saveState === 'conflict' && <><IconAlert width={14} height={14} /> Changes conflict</>}
          </span>}
          <PresenceIndicator docId={doc.id} currentUser={user} />
          <button className="btn btn-quiet ed-collab-btn" ref={historyTriggerRef} onClick={() => setHistoryOpen(true)} disabled={titleEditing}>History</button>
          <button className="btn btn-quiet ed-collab-btn" ref={commentsTriggerRef} onClick={() => setCommentsOpen(true)}>Comments</button>
          <button ref={shareTriggerRef} className="btn btn-primary" onClick={() => setShareOpen(true)}>
            {isOwner ? 'Share' : 'People'}
          </button>
        </div>
      </header>

      {saveState === 'conflict' && <aside className="draft-conflict" role="alert">
        <div><strong>Your draft has not overwritten the shared document.</strong><p>Another tab or collaborator changed the saved content. Preserve your rich-text draft as a separate owned copy; the original stays unchanged.</p>
          {recoveryError && <p>{recoveryError}</p>}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => void recoverDraft()} disabled={recovering}>
          {recovering ? 'Saving copy…' : 'Save draft as a copy'}
        </button>
      </aside>}

      <Editor
        key={`${doc.id}:${editorRevision}`}
        initialContent={doc.content}
        documentTitle={doc.title}
        readOnly={!canEdit || recovering}
        onChange={handleContentChange}
      />

      <footer className="ed-foot">{canEdit ? "Editing" : "Viewing"} • Demo workspace</footer>

      {shareOpen && (
        <ShareDialog
          docId={doc.id}
          docTitle={doc.title}
          isOwner={isOwner}
          currentUserRole={doc.role}
          currentUser={user}
          onClose={closeShare}
        />
      )}
      {commentsOpen && <CommentsPanel docId={doc.id} role={doc.role} onClose={closeComments} />}
      {historyOpen && (
        <VersionHistoryDialog
          docId={doc.id}
          isOwner={isOwner}
          canEdit={canEdit}
          documentTitle={doc.title}
          onClose={closeHistory}
          flush={flush}
          onRestore={(restored) => {
            queueRef.current?.replacePersisted(restored.content);
            if (contentVersionRef.current) contentVersionRef.current.value = restored.contentVersion;
            setDoc(restored);
            setEditorRevision((n) => n + 1);
            setSaveState('saved');
          }}
        />
      )}
    </div>
  );
}
