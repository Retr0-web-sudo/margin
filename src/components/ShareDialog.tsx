import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Person, User } from '../types';
import { errorMessage, initials } from '../utils';
import { IconCheck, IconChevronDown, IconClose } from './icons';

type Props = {
  docId: string;
  docTitle: string;
  isOwner: boolean;
  currentUser: User;
  onClose: () => void;
};

export default function ShareDialog({ docId, docTitle, isOwner, currentUser, onClose }: Props) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [granting, setGranting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.people(docId), api.users()])
      .then(([p, u]) => {
        if (cancelled) return;
        setPeople(p.people);
        setAllUsers(u.users);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [docId]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), select:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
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
  }, [onClose]);

  const grantedIds = new Set(people?.map((p) => p.user.id) ?? []);
  const available = allUsers.filter(
    (u) => u.id !== currentUser.id && !grantedIds.has(u.id)
  );

  async function grant() {
    if (!selectedId) return;
    setGranting(true);
    setError(null);
    setSuccess(null);
    try {
      const r = await api.share(docId, selectedId);
      setPeople(r.people);
      const granted = allUsers.find((u) => u.id === selectedId);
      setSuccess(`Access granted to ${granted?.name ?? 'user'}.`);
      setSelectedId('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setGranting(false);
      selectRef.current?.focus();
    }
  }

  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        ref={dialogRef}
      >
        <div className="dialog-head">
          <h2 id="share-title">Share “{docTitle}”</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose} ref={closeRef}>
            <IconClose />
          </button>
        </div>
        <p className="dialog-sub">Grant access to someone in this workspace.</p>

        {!isOwner && (
          <p className="dialog-note" role="note">
            Only the document owner can grant access. You can read and edit this document.
          </p>
        )}

        <p className="field-label" id="add-person-label">
          Add a person
        </p>
        <div className="share-row">
          <div className="select-wrap">
            <select
              ref={selectRef}
              className="select"
              aria-labelledby="add-person-label"
              value={selectedId}
              disabled={!isOwner || people === null}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setSuccess(null);
              }}
            >
              <option value="">
                {available.length === 0
                  ? 'No one else to add'
                  : 'Select another user…'}
              </option>
              {available.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.email}
                </option>
              ))}
            </select>
            <span className="select-chevron" aria-hidden="true">
              <IconChevronDown width={16} height={16} />
            </span>
          </div>
          <div className="role-chip" aria-hidden="true">
            Role: Editor
          </div>
          <button
            className="btn btn-primary"
            disabled={!isOwner || !selectedId || granting}
            onClick={() => void grant()}
          >
            {granting ? 'Granting…' : 'Grant access'}
          </button>
        </div>
        {!isOwner && available.length === 0 && people !== null && (
          <p className="field-hint">Everyone in this workspace already has access.</p>
        )}

        <hr className="dialog-rule" />

        <p className="field-label">People with access</p>
        <ul className="people">
          {people === null && (
            <li className="people-loading" role="status">
              Loading access list…
            </li>
          )}
          {people?.map((p) => (
            <li key={p.user.id} className="person">
              <span className="avatar">{initials(p.user.name)}</span>
              <span className="person-text">
                <strong>{p.user.name}</strong>
                <small>{p.user.email}</small>
              </span>
              <span className={`person-role${p.role === 'owner' ? ' owner' : ''}`}>
                {p.role === 'owner' ? 'Owner' : 'Editor'}
              </span>
            </li>
          ))}
        </ul>

        {success && (
          <p className="inline-success" role="status">
            <IconCheck width={15} height={15} /> {success}
          </p>
        )}
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-foot">
          <button className="btn btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
