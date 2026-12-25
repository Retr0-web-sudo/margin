import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Comment, DocumentRole } from '../types';
import { errorMessage, initials } from '../utils';
import { IconClose } from './icons';
import './collaboration.css';

type Props = { docId: string; role: DocumentRole; onClose: () => void };

const MAX_COMMENT_LENGTH = 2000;

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(date);
}

export default function CommentsPanel({ docId, role, onClose }: Props) {
  const canComment = role === 'owner' || role === 'editor';
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const requestGeneration = useRef(0);
  const alive = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const refresh = useCallback(async (manual = false) => {
    const generation = ++requestGeneration.current;
    if (manual) setRefreshing(true);
    try {
      const result = await api.comments(docId);
      if (alive.current && generation === requestGeneration.current) {
        setComments(result.comments);
        setLoadError(null);
      }
    } catch (err) {
      if (alive.current && generation === requestGeneration.current) setLoadError(errorMessage(err));
    } finally {
      if (alive.current && generation === requestGeneration.current) setRefreshing(false);
    }
  }, [docId]);

  useEffect(() => {
    alive.current = true;
    setComments(null);
    setDraft('');
    setLoadError(null);
    setPostError(null);
    setNotice('');
    void refresh();
    // This is a document-wide conversation, not realtime cursors or inline suggestions.
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 7000);
    return () => {
      alive.current = false;
      requestGeneration.current += 1;
      window.clearInterval(interval);
    };
  }, [refresh]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      } else if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        ));
        if (!focusable.length) return;
        if (event.shiftKey && document.activeElement === focusable[0]) {
          event.preventDefault();
          focusable[focusable.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
          event.preventDefault();
          focusable[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  async function post() {
    const body = draft.trim();
    if (!canComment || posting || !body || body.length > MAX_COMMENT_LENGTH) return;
    setPosting(true);
    setPostError(null);
    setNotice('');
    try {
      const result = await api.addComment(docId, body);
      if (!alive.current) return;
      // Invalidate an older poll so it cannot remove the newly posted comment.
      requestGeneration.current += 1;
      setComments((old) => [...(old ?? []).filter((c) => c.id !== result.comment.id), result.comment]);
      setDraft('');
      setNotice('Comment posted.');
      void refresh();
    } catch (err) {
      if (alive.current) setPostError(errorMessage(err));
    } finally {
      if (alive.current) {
        setPosting(false);
        inputRef.current?.focus();
      }
    }
  }

  return (
    <div className="overlay margin-comments-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="dialog margin-comments-dialog" role="dialog" aria-modal="true"
        aria-labelledby="document-comments-title" ref={dialogRef}>
        <div className="dialog-head">
          <h2 id="document-comments-title">Comments {comments !== null && <span className="margin-comments-count">{comments.length}</span>}</h2>
          <button className="icon-btn" aria-label="Close comments" onClick={onClose} ref={closeRef}><IconClose /></button>
        </div>
        <p className="dialog-sub">Discussion for this document.</p>
        <div className="margin-comments-tools">
          <span>Document-wide thread</span>
          <button type="button" className="btn btn-secondary" disabled={refreshing}
            onClick={() => void refresh(true)}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </div>
        {loadError && <p className="inline-error" role="alert">{loadError} Use Refresh to try again.</p>}
        <div className="margin-comments-thread" aria-label="Document discussion">
          {comments === null && !loadError && <p className="margin-comments-empty" role="status">Loading comments…</p>}
          {comments?.length === 0 && <div className="margin-comments-empty"><strong>No comments yet</strong><p>{canComment ? 'Start a discussion about this document.' : 'There is no discussion to read yet.'}</p></div>}
          {comments && comments.length > 0 && <ol className="margin-comments-list">
            {comments.map((comment) => <li key={comment.id} className="margin-comment">
              <span className="avatar" aria-hidden="true">{initials(comment.author.name)}</span>
              <div className="margin-comment-body">
                <div className="margin-comment-by"><strong>{comment.author.name}</strong><time dateTime={comment.createdAt}>{dateLabel(comment.createdAt)}</time></div>
                <p>{comment.body}</p>
              </div>
            </li>)}
          </ol>}
        </div>
        {canComment ? <form className="margin-comments-form" onSubmit={(event) => { event.preventDefault(); void post(); }}>
          <label className="field-label" htmlFor="new-document-comment">Add a comment</label>
          <textarea id="new-document-comment" ref={inputRef} rows={4} maxLength={MAX_COMMENT_LENGTH}
            value={draft} disabled={posting} placeholder="Share a thought or feedback…"
            aria-describedby="comment-length" onChange={(event) => { setDraft(event.target.value); setPostError(null); setNotice(''); }} />
          {postError && <p className="inline-error" role="alert">{postError}</p>}
          <p className="sr-only" role="status">{notice}</p>
          <div className="margin-comments-actions">
            <span id="comment-length">{draft.length}/{MAX_COMMENT_LENGTH}</span>
            <button className="btn btn-primary" type="submit" disabled={posting || !draft.trim()}>{posting ? 'Posting…' : 'Post comment'}</button>
          </div>
        </form> : <p className="dialog-note margin-comments-viewer">You have viewer access. You can read the discussion, but only owners and editors can post.</p>}
      </div>
    </div>
  );
}
