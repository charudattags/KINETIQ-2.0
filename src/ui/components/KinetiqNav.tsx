import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NAV_TABS, type NavTabId } from '../router';

interface KinetiqNavProps {
  active: NavTabId;
  onSelect: (tab: NavTabId) => void;
}

/**
 * Numbered index tab bar (01 02 03 ...) with a 2px sliding signal underline.
 */
export function KinetiqNav({ active, onSelect }: KinetiqNavProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [bar, setBar] = useState({ left: 0, top: 0, width: 0 });

  const updateIndicator = () => {
    const nav = navRef.current;
    const btn = btnRefs.current[active];
    if (!nav || !btn) return;
    setBar({
      left: btn.offsetLeft,
      top: btn.offsetTop + btn.offsetHeight - 2,
      width: btn.offsetWidth,
    });
  };

  useLayoutEffect(() => {
    updateIndicator();
  }, [active]);

  useEffect(() => {
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % NAV_TABS.length
        : (idx - 1 + NAV_TABS.length) % NAV_TABS.length;
    const nextTab = NAV_TABS[nextIdx];
    btnRefs.current[nextTab.id]?.focus();
    onSelect(nextTab.id);
  };

  return (
    <nav ref={navRef} className="kinetiq-nav" aria-label="Primary navigation">
      {NAV_TABS.map((tab, i) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[tab.id] = el;
            }}
            type="button"
            className={`kinetiq-nav-btn ${isActive ? 'is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="kinetiq-nav-idx">{tab.index}</span>
            <span>{tab.label}</span>
          </button>
        );
      })}
      <span
        className="kinetiq-nav-line"
        aria-hidden
        style={{
          width: bar.width,
          transform: `translate3d(${bar.left}px, ${bar.top}px, 0)`,
        }}
      />
    </nav>
  );
}
