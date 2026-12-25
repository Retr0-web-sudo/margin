import { useEffect, useState } from 'react';
import { historyPresenceApi, otherActivePeople, PRESENCE_POLL_INTERVAL, type PresenceEntry } from '../historyPresenceApi';
import type { User } from '../types';
import { initials } from '../utils';
import './historyPresence.css';

type Props = { docId: string; currentUser: User };
type PresenceState = { entries: PresenceEntry[]; failed: boolean; loaded: boolean };

export default function PresenceIndicator({ docId, currentUser }: Props) {
  const [state, setState] = useState<PresenceState>({ entries: [], failed: false, loaded: false });
  useEffect(() => {
    let disposed = false;
    let controller: AbortController | null = null;
    let timer: number | undefined;
    let running = false;
    const isHidden = () => document.visibilityState === 'hidden';
    setState({ entries: [], failed: false, loaded: false });

    const poll = async () => {
      if (disposed || running || isHidden()) return;
      running = true;
      controller = new AbortController();
      const activeController = controller;
      const timeout = window.setTimeout(() => activeController.abort(), 10_000);
      try {
        const r = await historyPresenceApi.heartbeat(docId, activeController.signal);
        if (!disposed && !isHidden()) {
          if (!Array.isArray(r?.presence)) throw new Error('Invalid presence response');
          setState({ entries: r.presence, failed: false, loaded: true });
        }
      } catch {
        if (!disposed && !isHidden()) {
          // Never claim another person is active when a poll has failed.
          setState({ entries: [], failed: true, loaded: true });
        }
      } finally {
        window.clearTimeout(timeout);
        running = false;
        controller = null;
      }
    };

    const updateVisibility = () => {
      if (isHidden()) {
        controller?.abort();
        setState({ entries: [], failed: false, loaded: false });
        if (timer !== undefined) window.clearInterval(timer);
        timer = undefined;
      } else {
        void poll();
        if (timer === undefined) timer = window.setInterval(() => void poll(), PRESENCE_POLL_INTERVAL);
      }
    };
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      disposed = true;
      controller?.abort();
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, [docId, currentUser.id]);

  const others = otherActivePeople(state.entries, currentUser.id);
  const label = state.failed ? 'Presence unavailable' : !state.loaded ? 'Checking presence' :
    others.length ? `${others.map(entry => entry.user.name).join(', ')} recently active` : 'Only you recently active';
  return (
    <div className="margin-presence" role="group" aria-label={label} title={label}>
      {others.slice(0, 3).map(({ user }) => (
        <span key={user.id} className="avatar margin-presence-person" aria-label={`${user.name} recently active`} title={`${user.name} · Recently active`}>
          {initials(user.name)}
        </span>
      ))}
      {others.length > 3 && <span className="margin-presence-more">+{others.length - 3}</span>}
      <span className="avatar margin-presence-self" title={`${currentUser.name} (you)`}>{initials(currentUser.name)}</span>
      {state.failed && <span className="margin-presence-offline" aria-hidden="true">?</span>}
      <span className="sr-only" role="status">{label}</span>
    </div>
  );
}
