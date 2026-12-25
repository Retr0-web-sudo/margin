import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { User } from '../types';
import { initials } from '../utils';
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
  onNew: () => void;
  onImport: () => void;
  busy?: boolean;
};

const NAV: Array<{ key: Filter; label: string; icon: typeof IconAll }> = [
  { key: 'all', label: 'All documents', icon: IconAll },
  { key: 'owned', label: 'Owned by me', icon: IconOwned },
  { key: 'shared', label: 'Shared with me', icon: IconShared },
];

export default function Sidebar({ filter, onFilter, user, onSwitch, onNew, onImport, busy }: Props) {
  const [switching, setSwitching] = useState(false);
  const [users, setUsers] = useState<User[] | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!switching || users) return;
    api.users().then((r) => setUsers(r.users)).catch(() => setUsers([]));
  }, [switching, users]);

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
        )}
        <button
          className="account-btn"
          onClick={() => setSwitching((v) => !v)}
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
        <p className="account-note">Demo account</p>
      </div>
    </aside>
  );
}
