import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { UserProfile } from '../../sdk';
import { IconCheck, IconChevron, IconClose, IconPlus, IconUser } from '../icons';
import { motionTransition, springDefault } from '../theme';

export function ProfileSwitcher({
  profiles,
  activeId,
  onSelect,
  onAdd,
  onDelete,
}: {
  profiles: UserProfile[];
  activeId: string;
  onSelect: (id: string) => void;
  onAdd: (name: string, tag: string) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('Live testing');
  const active = profiles.find((p) => p.id === activeId);

  return (
    <div className="profile-switch">
      <button type="button" className="profile-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="profile-avatar">{(active?.name ?? '?').slice(0, 1)}</span>
        <span className="profile-copy">
          <b>{active?.name ?? 'Loading'}</b>
          <em>{active?.tag ?? 'tester'}</em>
        </span>
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={motionTransition(springDefault)}>
          <IconChevron size={15} />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <>
            <button
              type="button"
              className="pop-backdrop"
              aria-label="Close tester list"
              onClick={() => {
                setOpen(false);
                setAdding(false);
              }}
            />
            <motion.div
              className="profile-pop"
              initial={{ opacity: 0, y: -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={motionTransition(springDefault)}
            >
              <div className="pop-head">
                <span className="rail-title">Testers</span>
                <button type="button" className="icon-pill" onClick={() => setOpen(false)} aria-label="Close">
                  <IconClose size={15} />
                </button>
              </div>
              <div className="pop-list">
                {profiles.map((profile) => (
                  <div key={profile.id} className={`pop-row ${profile.id === activeId ? 'is-active' : ''}`}>
                    <button
                      type="button"
                      className="pop-select"
                      onClick={() => {
                        onSelect(profile.id);
                        setOpen(false);
                      }}
                    >
                      <span className="context-avatar small">{profile.name.slice(0, 1)}</span>
                      <span className="pop-row-copy">
                        <b>{profile.name}</b>
                        <em>{profile.tag}</em>
                      </span>
                      {profile.id === activeId && <IconCheck size={16} />}
                    </button>
                    <button
                      type="button"
                      className="pop-delete"
                      onClick={() => onDelete(profile.id)}
                      aria-label={`Delete ${profile.name}`}
                      title="Delete tester"
                    >
                      <IconClose size={13} />
                    </button>
                  </div>
                ))}
              </div>

              {adding ? (
                <form
                  className="pop-add-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!name.trim()) return;
                    onAdd(name.trim(), tag.trim() || 'Live testing');
                    setName('');
                    setAdding(false);
                    setOpen(false);
                  }}
                >
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Tester name"
                    aria-label="New tester name"
                    autoFocus
                  />
                  <input
                    value={tag}
                    onChange={(event) => setTag(event.target.value)}
                    placeholder="Focus, e.g. ACL week 6"
                    aria-label="Tester focus"
                  />
                  <button type="submit" className="btn btn-primary small-btn" disabled={!name.trim()}>
                    <IconUser size={15} /> Create profile
                  </button>
                </form>
              ) : (
                <button type="button" className="pop-add" onClick={() => setAdding(true)}>
                  <IconPlus size={15} /> Add new tester
                </button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
