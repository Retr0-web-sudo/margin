import { createElement, Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { afterSuccessfulFlush, historyPresenceApi, type VersionDetail, type VersionSummary } from '../historyPresenceApi';
import type { DocDetail } from '../types';
import { errorMessage, initials } from '../utils';
import { IconClose } from './icons';
import './historyPresence.css';

type Props = {
  docId: string;
  documentTitle: string;
  isOwner: boolean;
  canEdit?: boolean;
  flush: () => Promise<boolean>;
  onRestore: (document: DocDetail) => void | Promise<void>;
  onClose: () => void;
};

type ContentNode = { type?: unknown; text?: unknown; attrs?: unknown; marks?: unknown; content?: unknown };
const safeNodes = { paragraph: 'p', bulletList: 'ul', orderedList: 'ol', listItem: 'li', blockquote: 'blockquote', codeBlock: 'pre' } as const;

/** Read-only React rendering of saved TipTap JSON. Never renders stored raw HTML. */
function renderSavedNode(value: unknown, key: number): ReactNode {
  if (!value || typeof value !== 'object') return null;
  const node = value as ContentNode;
  if (node.type === 'text' && typeof node.text === 'string') {
    let child: ReactNode = node.text;
    if (Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        if (!mark || typeof mark !== 'object') continue;
        const marks = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code' } as const;
        const type = String(mark.type);
        const tag = Object.hasOwn(marks, type) ? marks[type as keyof typeof marks] : undefined;
        if (tag) child = createElement(tag, null, child);
      }
    }
    return <Fragment key={key}>{child}</Fragment>;
  }
  const children = Array.isArray(node.content) ? node.content.map(renderSavedNode) : [];
  if (node.type === 'hardBreak') return <br key={key} />;
  if (node.type === 'horizontalRule') return <hr key={key} />;
  if (node.type === 'heading') {
    const level = node.attrs && typeof node.attrs === 'object' && 'level' in node.attrs ? Number(node.attrs.level) : 2;
    const tag = Number.isInteger(level) && level >= 1 && level <= 6 ? `h${level}` : 'h2';
    return createElement(tag, { key }, children);
  }
  if (typeof node.type === 'string' && Object.hasOwn(safeNodes, node.type)) {
    return createElement(safeNodes[node.type as keyof typeof safeNodes], { key }, children);
  }
  return <Fragment key={key}>{children}</Fragment>;
}

function when(value: string) {
  const time = new Date(value);
  return Number.isFinite(time.valueOf()) ? time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown date';
}

export default function VersionHistoryDialog({ docId, documentTitle, isOwner, canEdit = true, flush, onRestore, onClose }: Props) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [version, setVersion] = useState<VersionDetail | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [pending, setPending] = useState<'checkpoint' | 'restore' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [reload, setReload] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  useEffect(() => {
    const controller = new AbortController();
    historyPresenceApi.versions(docId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(result?.versions)) throw new Error('Invalid history response');
      setVersions(result.versions);
      setSelectedId(previous => result.versions.some(v => v.id === previous) ? previous : result.versions[0]?.id ?? '');
    }).catch(err => { if (!controller.signal.aborted) { setError(errorMessage(err)); setVersions([]); } });
    return () => controller.abort();
  }, [docId, reload]);

  useEffect(() => {
    setConfirmRestore(false);
    setVersion(null);
    if (!selectedId) { setPreviewLoading(false); return; }
    const controller = new AbortController();
    setPreviewLoading(true);
    historyPresenceApi.version(docId, selectedId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!result?.version || result.version.id !== selectedId) throw new Error('Invalid checkpoint response');
      setVersion(result.version);
      setPreviewLoading(false);
    }).catch(err => {
      if (!controller.signal.aborted) { setError(errorMessage(err)); setPreviewLoading(false); }
    });
    return () => controller.abort();
  }, [docId, selectedId, reload]);

  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (!pending) onClose();
      } else if (event.key === 'Tab' && dialogRef.current) {
        const items = dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose, pending]);

  async function checkpoint() {
    if (pending || !canEdit) return;
    setPending('checkpoint'); setNotice(''); setError('');
    try {
      const result = await afterSuccessfulFlush(flush, () => historyPresenceApi.checkpoint(docId));
      if (result?.version?.id) setSelectedId(result.version.id);
      setNotice('Checkpoint created.');
      setReload(v => v + 1);
    } catch (err) { setError(errorMessage(err)); }
    finally { setPending(null); }
  }

  async function restore() {
    if (pending || !isOwner || !canEdit || !confirmRestore || !version || version.id !== selectedId) return;
    setPending('restore'); setNotice(''); setError('');
    try {
      const result = await afterSuccessfulFlush(flush, () => historyPresenceApi.restore(docId, version.id));
      if (!result?.document || result.document.id !== docId) throw new Error('Restore returned an invalid document. Reopen the document to verify its state.');
      await onRestore(result.document);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setPending(null); setConfirmRestore(false); }
  }

  return (
    <div className="overlay margin-history-overlay" onMouseDown={e => { if (!pending && e.currentTarget === e.target) onClose(); }}>
      <section ref={dialogRef} className="dialog margin-history-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId}>
        <div className="dialog-head">
          <div><h2 id={headingId}>Version history</h2><p className="dialog-sub margin-history-sub">{documentTitle} · Saved checkpoints</p></div>
          <button className="icon-btn" ref={closeRef} onClick={onClose} disabled={!!pending} aria-label="Close version history"><IconClose /></button>
        </div>
        <div className="margin-history-toolbar">
          <p>Review saved snapshots without changing this document.</p>
          {canEdit && <button className="btn btn-primary" onClick={() => void checkpoint()} disabled={!!pending || versions === null}>
            {pending === 'checkpoint' ? 'Saving checkpoint…' : 'Save checkpoint'}
          </button>}
        </div>
        {error && <p className="inline-error" role="alert">{error} <button className="margin-history-text-button" disabled={!!pending} onClick={() => { setError(''); setReload(v => v + 1); }}>Retry</button></p>}
        {notice && <p className="inline-success" role="status">{notice}</p>}
        <div className="margin-history-grid">
          <div className="margin-history-list" aria-label="Saved versions">
            <h3>Checkpoints</h3>
            {versions === null ? <p role="status">Loading history…</p> : versions.length === 0 ? <p>No checkpoints to show.</p> : (
              <ul>{versions.map(item => (
                <li key={item.id}>
                  <button type="button" disabled={!!pending} className={`margin-history-item${item.id === selectedId ? ' selected' : ''}`} aria-pressed={item.id === selectedId} onClick={() => { setSelectedId(item.id); setError(''); }}>
                    <span className="avatar sm">{initials(item.editor.name)}</span>
                    <span><strong>{item.title}</strong><small>{when(item.createdAt)}</small><small>{item.editor.name}</small></span>
                  </button>
                </li>
              ))}</ul>
            )}
          </div>
          <div className="margin-history-preview" aria-label="Read-only checkpoint preview">
            {previewLoading ? <p role="status">Loading preview…</p> : version ? (
              <article><div className="margin-history-preview-meta"><span>Read-only preview</span><span>{when(version.createdAt)}</span></div>
                <h2>{version.title}</h2>
                <div className="margin-history-paper">{renderSavedNode(version.content, 0)}</div>
              </article>
            ) : <p>Select a checkpoint to view its saved contents.</p>}
          </div>
        </div>
        {confirmRestore && <p className="dialog-note margin-history-confirm" role="alert">Restore replaces the current title and text with this checkpoint. This creates a new saved version on the server.</p>}
        <div className="dialog-foot margin-history-foot">
          {isOwner && canEdit && version?.id === selectedId && version && !confirmRestore && <button className="btn btn-secondary" disabled={!!pending || previewLoading} onClick={() => setConfirmRestore(true)}>Restore this version</button>}
          {confirmRestore && <><button className="btn btn-secondary" disabled={!!pending} onClick={() => setConfirmRestore(false)}>Cancel restore</button><button className="btn btn-primary" disabled={!!pending} onClick={() => void restore()}>{pending === 'restore' ? 'Restoring…' : 'Confirm restore'}</button></>}
          {!confirmRestore && <button className="btn btn-secondary" onClick={onClose} disabled={!!pending}>Done</button>}
        </div>
      </section>
    </div>
  );
}
