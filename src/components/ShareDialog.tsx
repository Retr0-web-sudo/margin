import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { DocumentRole, Person, User } from '../types';
import { errorMessage, initials } from '../utils';
import { IconCheck, IconChevronDown, IconClose } from './icons';
import './collaboration.css';

type ShareRole = 'viewer' | 'editor';
type Props = {
  docId: string;
  docTitle: string;
  isOwner: boolean;
  currentUser: User;
  currentUserRole?: DocumentRole;
  onClose: () => void;
};

const roleLabel = (role: DocumentRole) => role === 'owner' ? 'Owner' : role === 'viewer' ? 'Viewer' : 'Editor';

export default function ShareDialog({ docId, docTitle, isOwner, currentUser, currentUserRole, onClose }: Props) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedRole, setSelectedRole] = useState<ShareRole>('editor');
  const [busy, setBusy] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoke, setRevoke] = useState<Person | null>(null);
  const [loading, setLoading] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const alive = useRef(false);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const p = await api.people(docId);
      const users = isOwner ? (await api.users()).users : [];
      if (alive.current && request === requestRef.current) {
        setPeople(p.people);
        setAllUsers(users);
      }
    } catch (err) {
      if (alive.current && request === requestRef.current) setError(errorMessage(err));
    } finally {
      if (alive.current && request === requestRef.current) setLoading(false);
    }
  }, [docId, isOwner]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      requestRef.current += 1;
    };
  }, [load]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), select:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const grantedIds = new Set(people?.map((p) => p.user.id) ?? []);
  const available = allUsers.filter((u) => u.id !== currentUser.id && !grantedIds.has(u.id));
  const viewer = (people?.find((p) => p.user.id === currentUser.id)?.role ?? currentUserRole) === 'viewer';

  async function changeRole(userId: string, role: ShareRole, name: string, added: boolean) {
    if (!isOwner || busy || !userId) return;
    setBusy(userId);
    setError(null);
    setSuccess(null);
    try {
      const r = await api.share(docId, userId, role);
      if (!alive.current) return;
      setPeople(r.people);
      setSuccess(added ? `Access granted to ${name} as ${roleLabel(role)}.` : `${name} is now a ${roleLabel(role).toLowerCase()}.`);
      if (added) setSelectedId('');
    } catch (err) {
      if (alive.current) setError(errorMessage(err));
    } finally {
      if (alive.current) {
        setBusy(null);
        if (added) requestAnimationFrame(() => selectRef.current?.focus());
      }
    }
  }

  async function removeAccess(person: Person) {
    if (!isOwner || busy || person.role === 'owner') return;
    setBusy(person.user.id);
    setError(null);
    setSuccess(null);
    try {
      const r = await api.revokeShare(docId, person.user.id);
      if (!alive.current) return;
      setPeople(r.people);
      setSuccess(`Access removed for ${person.user.name}.`);
      setRevoke(null);
      requestAnimationFrame(() => selectRef.current?.focus());
    } catch (err) {
      if (alive.current) setError(errorMessage(err));
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog margin-share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title" ref={dialogRef}>
        <div className="dialog-head">
          <h2 id="share-title">Share “{docTitle}”</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose} ref={closeRef}><IconClose /></button>
        </div>
        <p className="dialog-sub">{isOwner ? 'Manage who can open and edit this document.' : 'See who has access to this document.'}</p>
        {!isOwner && <p className="dialog-note" role="note">
          {viewer ? 'You can read this document and its comments, but cannot edit or comment.' : 'You can read, edit and comment on this document.'} Only the owner can change access.
        </p>}

        {isOwner && <>
          <p className="field-label" id="add-person-label">Add a person</p>
          <div className="share-row">
            <div className="select-wrap margin-share-person">
              <select ref={selectRef} className="select" aria-labelledby="add-person-label" value={selectedId}
                disabled={loading || people === null || !!busy}
                onChange={(e) => { setSelectedId(e.target.value); setSuccess(null); }}>
                <option value="">{available.length === 0 ? 'No one else to add' : 'Select another user…'}</option>
                {available.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.email}</option>)}
              </select>
              <span className="select-chevron" aria-hidden="true"><IconChevronDown width={16} height={16} /></span>
            </div>
            <div className="select-wrap margin-share-role">
              <select className="select" aria-label="Role for new collaborator" value={selectedRole}
                disabled={!!busy} onChange={(e) => setSelectedRole(e.target.value as ShareRole)}>
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <span className="select-chevron" aria-hidden="true"><IconChevronDown width={16} height={16} /></span>
            </div>
            <button className="btn btn-primary" disabled={!selectedId || !!busy || loading}
              onClick={() => void changeRole(selectedId, selectedRole, allUsers.find((u) => u.id === selectedId)?.name ?? 'user', true)}>
              {busy === selectedId && !!busy ? 'Granting…' : 'Grant access'}
            </button>
          </div>
          <p className="field-hint">Editors can edit and comment. Viewers have read-only access.</p>
          <hr className="dialog-rule" />
        </>}

        <p className="field-label">People with access</p>
        <ul className="people">
          {people === null && !error && <li className="people-loading" role="status">Loading access list…</li>}
          {people?.map((person) => <li key={person.user.id}>
            <div className="person">
              <span className="avatar" aria-hidden="true">{initials(person.user.name)}</span>
              <span className="person-text"><strong>{person.user.name}</strong><small>{person.user.email}</small></span>
              {isOwner && person.role !== 'owner' ? <span className="margin-person-actions">
                <select className="margin-person-role-select" aria-label={`Access role for ${person.user.name}`} value={person.role}
                  disabled={!!busy} onChange={(e) => void changeRole(person.user.id, e.target.value as ShareRole, person.user.name, false)}>
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button type="button" className="btn btn-secondary margin-revoke-btn" aria-label={`Remove access for ${person.user.name}`}
                  disabled={!!busy} onClick={() => setRevoke(person)}>Remove</button>
              </span> : <span className={`person-role${person.role === 'owner' ? ' owner' : ''}`}>{roleLabel(person.role)}</span>}
            </div>
            {revoke?.user.id === person.user.id && <div className="margin-revoke-confirm">
              <p>Remove access for {person.user.name}?</p>
              <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => setRevoke(null)}>Cancel</button>
              <button type="button" className="btn btn-secondary margin-revoke-btn" disabled={!!busy} onClick={() => void removeAccess(person)}>Confirm removal</button>
            </div>}
          </li>)}
        </ul>
        {success && <p className="inline-success" role="status"><IconCheck width={15} height={15} /> {success}</p>}
        {error && <p className="inline-error" role="alert">{error} {people === null && <button className="btn btn-secondary" disabled={loading} onClick={() => void load()}>Retry</button>}</p>}
        <div className="dialog-foot"><button className="btn btn-secondary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
