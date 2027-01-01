import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api';
import type { User } from '../types';
import { errorMessage, initials } from '../utils';
import {
  IconAll,
  IconChevronDown,
  IconOwned,
  IconPlus,
  IconShared,
  IconUpload,
  Mark,
} from './icons';

type Filter = 'all' | 'owned' | 'shared';

type Props = {
  filter: Filter;
  onFilter: (filter: Filter) => void;
  user: User;
  onSwitch: (userId: string) => void;
  onCreateDemoAccount: (name: string) => Promise<void>;
  onNew: () => void;
  onImport: () => void;
  busy?: boolean;
};

const NAV: Array<{ key: Filter; label: string; icon: typeof IconAll }> = [
  { key: 'all', label: 'All documents', icon: IconAll },
  { key: 'owned', label: 'Owned by me', icon: IconOwned },
  { key: 'shared', label: 'Shared with me', icon: IconShared },
];

export default function Sidebar({ filter, onFilter, user, onSwitch, onCreateDemoAccount, onNew, onImport, busy }: Props) {
  const [switching, setSwitching] = useState(false);
  const [users, setUsers] = useState<User[] | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);
  const createDialog = useRef<HTMLDialogElement>(null);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [demoName, setDemoName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  function openCreateDialog() {
    setSwitching(false);
    setDemoName('');
    setCreateError(null);
    createDialog.current?.showModal();
    nameRef.current?.focus();
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = demoName.trim();
    const size = [...name].length;
    if (creating) return;
    if (size < 2 || size > 60 || /[\u0000-\u001f\u007f]/.test(name)) {
      setCreateError('Enter a fictional name of 2–60 characters.');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      await onCreateDemoAccount(name);
      setUsers(null);
      createDialog.current?.close();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    if (!switching) return;
    let cancelled = false;
    setUsers(null);
    api.users().then((r) => { if (!cancelled) setUsers(r.users); }).catch(() => { if (!cancelled) setUsers([]); });
    return () => { cancelled = true; };
  }, [switching]);

  useEffect(() => {
    if (!switching) return;
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitching(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [switching]);

  return (
    <aside className="sidebar">
      <div className="brand">
        <Mark size={30} />
        <span className="wordmark">Margin</span>
      </div>

      <div className="sidebar-actions">
        <button className="btn btn-primary btn-block" onClick={onNew} disabled={busy}>
          <IconPlus /> New document
        </button>
        <button className="btn btn-secondary btn-block" onClick={onImport} disabled={busy}>
          <IconUpload /> Import file
        </button>
        <p className="import-hint">Supported: .txt and .md, up to 1 MB</p>
      </div>

      <nav className="nav" aria-label="Documents">
        {NAV.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            className={`nav-item${filter === key ? ' active' : ''}`}
            onClick={() => onFilter(key)}
            disabled={busy}
            aria-current={filter === key ? 'page' : undefined}
          >
            <Icon /> {label}
          </button>
        ))}
      </nav>

      <div className="account" ref={switcherRef}>
        {switching && (
          <div className="account-pop" role="menu" aria-label="Switch demo account">
            <p className="account-pop-note">Simulated demo accounts</p>
            <div className="account-demo-list">
            {users === null && <p className="account-pop-loading">Loading accounts…</p>}
            {users?.map((u) => (
              <button
                key={u.id}
                role="menuitem"
                className={`account-option${u.id === user.id ? ' current' : ''}`}
                onClick={() => {
                  setSwitching(false);
                  if (u.id !== user.id) onSwitch(u.id);
                }}
              >
                <span className="avatar sm">{initials(u.name)}</span>
                <span className="account-option-text">
                  <strong>{u.name}</strong>
                  <small>{u.email}</small>
                </span>
                {u.id === user.id && <span className="account-current-label">Current</span>}
              </button>
            ))}
            </div>
          </div>
        )}
        <button
          className="account-btn"
          onClick={() => setSwitching((v) => !v)}
          disabled={busy}
          aria-expanded={switching}
          aria-haspopup="menu"
        >
          <span className="avatar">{initials(user.name)}</span>
          <span className="account-text">
            <strong>{user.name}</strong>
            <small>Switch demo account</small>
          </span>
          <IconChevronDown />
        </button>
        <button type="button" className="create-demo-trigger" ref={createTrigger} onClick={openCreateDialog} disabled={busy}>
          <IconPlus /> Create demo account
        </button>
        <p className="account-note">Shared demo · no real sign-in</p>
      </div>
      <dialog
        className="dialog create-demo-dialog"
        ref={createDialog}
        aria-labelledby="create-demo-title"
        aria-describedby="create-demo-description"
        onCancel={(event) => { if (creating) event.preventDefault(); }}
        onClose={() => createTrigger.current?.focus()}
      >
        <div className="dialog-head"><h2 id="create-demo-title">Create demo account</h2></div>
        <p className="dialog-sub" id="create-demo-description">Try Margin from a fresh workspace using a fictional name.</p>
        <p className="dialog-note">This is a public, shared simulation. Anyone can switch into demo accounts. Do not enter personal information or sensitive documents. No email or password is required.</p>
        <form className="create-demo-form" onSubmit={submitCreate}>
          <label htmlFor="demo-account-name">Fictional display name</label>
          <input
            id="demo-account-name"
            ref={nameRef}
            value={demoName}
            onChange={(event) => { setDemoName(event.target.value); setCreateError(null); }}
            placeholder="e.g. Taylor Morgan"
            autoComplete="off"
            disabled={creating}
            required
            aria-invalid={!!createError}
            aria-describedby={createError ? 'demo-creation-error' : undefined}
          />
          {createError && <p className="field-error" role="alert" id="demo-creation-error">{createError}</p>}
          <div className="dialog-foot">
            <button type="button" className="btn btn-secondary" disabled={creating} onClick={() => createDialog.current?.close()}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={creating}>{creating ? 'Creating…' : 'Create and continue'}</button>
          </div>
        </form>
      </dialog>
    </aside>
  );
}
