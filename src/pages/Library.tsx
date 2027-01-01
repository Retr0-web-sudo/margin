import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import Sidebar from '../components/Sidebar';
import { IconAlert, IconFile, IconMore, IconPencil } from '../components/icons';
import { useSession } from '../App';
import type { DocSummary } from '../types';
import { errorMessage, formatWhen, initials } from '../utils';
import { queryDocuments, type DocumentOrder } from '../libraryQuery';

type Filter = 'all' | 'owned' | 'shared';

export default function Library() {
  const { user, switchAccount, createDemoAccount } = useSession();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<DocumentOrder>('recent');
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadVersion = useRef(0);
  const renamePending = useRef(false);
  const renameCancelled = useRef(false);
  const visibleDocs = useMemo(() => queryDocuments(docs ?? [], search, order), [docs, search, order]);

  const load = useCallback(async (f: Filter) => {
    const version = ++loadVersion.current;
    try {
      const r = await api.listDocuments(f);
      if (loadVersion.current !== version) return;
      setDocs(r.documents);
      setError(null);
    } catch (err) {
      if (loadVersion.current !== version) return;
      setDocs((prev) => prev ?? []);
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    setDocs(null);
    void load(filter);
    return () => { ++loadVersion.current; };
  }, [filter, load, user?.id]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
        document.getElementById(`actions-${menuFor}`)?.focus();
      }
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuFor]);

  async function handleNew() {
    setBusy(true);
    try {
      const r = await api.createDocument();
      navigate(`/documents/${r.document.id}`);
    } catch (err) {
      setToast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.txt') && !lower.endsWith('.md')) {
      setToast('Only .txt and .md files are supported.');
      return;
    }
    if (file.size > 1024 * 1024) {
      setToast('File is too large. The limit is 1 MB.');
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const r = await api.importFile(file.name, text);
      navigate(`/documents/${r.document.id}`);
    } catch (err) {
      setToast(errorMessage(err));
      setBusy(false);
    }
  }

  async function handleSwitch(userId: string) {
    if (busy) return;
    ++loadVersion.current;
    setBusy(true);
    setDocs(null);
    try {
      await switchAccount(userId);
      setFilter('all');
      setSearch('');
      setMenuFor(null);
      setRenamingId(null);
    } catch (err) {
      setToast(errorMessage(err));
      await load(filter);
    } finally { setBusy(false); }
  }

  async function handleCreateDemoAccount(name: string) {
    if (busy) throw new Error('Finish the current action first.');
    ++loadVersion.current;
    setBusy(true);
    setDocs(null);
    try {
      await createDemoAccount(name);
      setFilter('all');
      setSearch('');
      setMenuFor(null);
      setRenamingId(null);
      setError(null);
    } catch(err) { await load(filter); throw err; }
    finally { setBusy(false); }
  }

  function startRename(doc: DocSummary) {
    if (doc.role === 'viewer' || busy) return;
    renameCancelled.current = false;
    setMenuFor(null);
    setRenamingId(doc.id);
    setRenameValue(doc.title);
    setRenameError(null);
  }

  async function commitRename(doc: DocSummary) {
    if (renameCancelled.current || renamePending.current) return;
    const title = renameValue.trim();
    if (!title || title.length > 200) {
      setRenameError('Title must be 1-200 characters.');
      return;
    }
    if (title === doc.title) {
      setRenamingId(null);
      return;
    }
    try {
      renamePending.current = true;
      setBusy(true);
      const { updatedAt } = await api.updateDocument(doc.id, { title });
      setRenamingId(null);
      setDocs((prev) =>
        prev ? prev.map((d) => (d.id === doc.id ? { ...d, title, updatedAt } : d)) : prev
      );
    } catch (err) {
      setRenameError(errorMessage(err));
    } finally { renamePending.current = false; setBusy(false); }
  }

  const emptyCopy =
    filter === 'shared'
      ? { title: 'Nothing shared yet', body: 'Documents shared with you will appear here.' }
      : {
          title: 'Nothing here yet',
          body: 'Create a document or import a text file to get started.',
        };

  return (
    <div className="app-shell">
      <Sidebar
        filter={filter}
        onFilter={setFilter}
        user={user!}
        onSwitch={handleSwitch}
        onCreateDemoAccount={handleCreateDemoAccount}
        onNew={handleNew}
        onImport={() => fileRef.current?.click()}
        busy={busy}
      />

      <main className="main">
        <header className="page-head">
          <p className="eyebrow">Workspace</p>
          <h1>Documents</h1>
          <p className="page-sub">Your work, all in one place.</p>
        </header>

        <div className="library-controls">
          <label><span>Search documents</span><input type="search" value={search} placeholder="Title or owner" onChange={event => setSearch(event.target.value)} /></label>
          <label><span>Sort by</span><select value={order} onChange={event => setOrder(event.target.value as DocumentOrder)}>
            <option value="recent">Recently edited</option><option value="title">Title A–Z</option><option value="owner">Owner A–Z</option>
          </select></label>
        </div>

        {error && (
          <div className="banner error" role="alert">
            <IconAlert /> {error}
            <button className="banner-action" onClick={() => void load(filter)}>
              Retry
            </button>
          </div>
        )}

        {docs === null ? (
          <p className="muted" role="status">
            Loading documents…
          </p>
        ) : docs.length === 0 && !error ? (
          <div className="empty">
            <span className="empty-icon">
              <IconFile width={22} height={22} />
            </span>
            <h2>{emptyCopy.title}</h2>
            <p>{emptyCopy.body}</p>
            {filter === 'shared' ? (
              <button className="btn btn-primary" onClick={() => setFilter('all')}>View all documents</button>
            ) : (
              <button className="btn btn-primary" onClick={handleNew} disabled={busy}>New document</button>
            )}
          </div>
        ) : visibleDocs.length === 0 && docs.length > 0 ? (
          <div className="empty"><span className="empty-icon"><IconFile width={22} height={22} /></span><h2>No matching documents</h2><p>Try a different title or owner.</p><button className="btn btn-secondary" onClick={() => setSearch('')}>Clear search</button></div>
        ) : (
          <>
          <div className="doc-table" role="table" aria-label="Documents">
            <div className="doc-row head" role="row">
              <span role="columnheader">Name</span>
              <span role="columnheader">Owner</span>
              <span role="columnheader">Last edited</span>
              <span role="columnheader" className="row-actions-head">
                <span className="sr-only">Actions</span>
              </span>
            </div>
            {visibleDocs.map((doc) => (
              <div
                className={`doc-row${renamingId === doc.id ? ' editing' : ''}`}
                role="row"
                key={doc.id}
                onClick={() => renamingId !== doc.id && navigate(`/documents/${doc.id}`)}
              >
                <span className="doc-name" role="cell">
                  <span className="doc-icon" aria-hidden="true">
                    <IconFile width={16} height={16} />
                  </span>
                  {renamingId === doc.id ? (
                    <span className="rename-cell" onClick={(e) => e.stopPropagation()}>
                      <input
                        autoFocus
                        className="rename-input"
                        value={renameValue}
                        aria-label="Document title"
                        onChange={(e) => {
                          setRenameValue(e.target.value);
                          setRenameError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename(doc);
                          if (e.key === 'Escape') { renameCancelled.current = true; setRenamingId(null); }
                        }}
                        onBlur={() => void commitRename(doc)}
                      />
                      {renameError && <span className="field-error">{renameError}</span>}
                    </span>
                  ) : (
                    <span className="doc-title-group">
                      <button
                      type="button"
                      className="doc-title"
                      title={doc.title}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/documents/${doc.id}`);
                      }}
                    >
                      {doc.title}
                    </button>
                      <span className={`badge ${doc.access}`}>
                        {doc.access === 'owned' ? 'Owned' : doc.role === 'viewer' ? 'View only' : 'Shared'}
                      </span>
                    </span>
                  )}
                </span>
                <span className="doc-owner" role="cell">
                  <span className="avatar sm">{initials(doc.owner.name)}</span>
                  {doc.owner.name}
                </span>
                <span className="doc-when" role="cell">
                  {formatWhen(doc.updatedAt)}
                </span>
                <span className="doc-actions" role="cell" onClick={(e) => e.stopPropagation()}>
                  {doc.role !== 'viewer' && <div className="kebab-wrap">
                    <button
                      className="icon-btn"
                      id={`actions-${doc.id}`}
                      aria-label={`Actions for ${doc.title}`}
                      title={`Actions for ${doc.title}`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === doc.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuFor(menuFor === doc.id ? null : doc.id);
                      }}
                    >
                      <IconMore />
                    </button>
                    {menuFor === doc.id && (
                      <div className="kebab-menu" role="menu">
                        <button
                          role="menuitem"
                          onClick={() => startRename(doc)}
                        >
                          <IconPencil width={15} height={15} /> Rename
                        </button>
                      </div>
                    )}
                  </div>}
                </span>
              </div>
            ))}
          </div>
            <p className="doc-count" role="status">
              {visibleDocs.length === docs.length ? `${docs.length} document${docs.length === 1 ? '' : 's'}` : `${visibleDocs.length} of ${docs.length} documents`}
            </p>
          </>
        )}

        <footer className="demo-foot">Margin / Workspace demo</footer>

        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,text/plain,text/markdown"
          hidden
          onChange={handleImportFile}
          aria-hidden="true"
          tabIndex={-1}
        />

        {toast && (
          <div className="toast" role="alert">
            <IconAlert /> {toast}
            <button className="toast-x" aria-label="Dismiss" onClick={() => setToast(null)}>
              ×
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

