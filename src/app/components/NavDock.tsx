import { motion } from 'motion/react';
import { IconCamera, IconChart, IconChat, IconCheck, IconGhost, IconTarget } from '../icons';
import { motionTransition, springDefault } from '../theme';

export type ViewId = 'live' | 'summary' | 'replay' | 'physio' | 'progress' | 'testlab';

const TABS: Array<{ id: ViewId; label: string; short: string; Icon: typeof IconCamera }> = [
  { id: 'live', label: 'Live studio', short: 'Live', Icon: IconCamera },
  { id: 'summary', label: 'Session summary', short: 'Summary', Icon: IconCheck },
  { id: 'replay', label: 'Ghost replay', short: 'Replay', Icon: IconGhost },
  { id: 'physio', label: 'Physio AI', short: 'Physio', Icon: IconChat },
  { id: 'progress', label: 'Progress', short: 'Progress', Icon: IconChart },
  { id: 'testlab', label: 'TestLab', short: 'TestLab', Icon: IconTarget },
];

export function NavDock({
  view,
  onChange,
  insight,
}: {
  view: ViewId;
  onChange: (view: ViewId) => void;
  insight?: boolean;
}) {
  return (
    <nav className="nav-dock" aria-label="Primary">
      {TABS.map(({ id, label, short, Icon }) => {
        const active = view === id;
        return (
          <button
            key={id}
            type="button"
            className={`nav-btn ${active ? 'is-active' : ''}`}
            onClick={() => onChange(id)}
            aria-current={active ? 'page' : undefined}
            aria-label={label}
          >
            {active && (
              <motion.span
                layoutId="nav-indicator"
                className="nav-indicator"
                transition={motionTransition(springDefault)}
              />
            )}
            <span className="nav-icon">
              <Icon size={20} />
              {id === 'physio' && insight && <span className="nav-dot" />}
            </span>
            <span className="nav-label">{short}</span>
          </button>
        );
      })}
    </nav>
  );
}
