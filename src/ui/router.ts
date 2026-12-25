export type ScreenId =
  | 'splash'
  | 'home'
  | 'select'
  | 'calibration'
  | 'workout'
  | 'summary'
  | 'replay'
  | 'physio'
  | 'progress'
  | 'testlab'
  | 'settings';

export type NavTabId = 'home' | 'workout' | 'summary' | 'progress' | 'testlab' | 'settings';

export interface NavTabDef {
  index: string;
  id: NavTabId;
  label: string;
}

export const NAV_TABS: NavTabDef[] = [
  { index: '01', id: 'home', label: 'Studio' },
  { index: '02', id: 'workout', label: 'Measure' },
  { index: '03', id: 'summary', label: 'Plates' },
  { index: '04', id: 'progress', label: 'Log' },
  { index: '05', id: 'testlab', label: 'Lab' },
  { index: '06', id: 'settings', label: 'Setup' },
];

export function navTabForScreen(screen: ScreenId): NavTabId {
  switch (screen) {
    case 'splash':
    case 'home':
    case 'select':
      return 'home';
    case 'calibration':
    case 'workout':
      return 'workout';
    case 'summary':
    case 'replay':
      return 'summary';
    case 'physio':
    case 'progress':
      return 'progress';
    case 'testlab':
      return 'testlab';
    case 'settings':
      return 'settings';
  }
}

export function screenToHash(screen: ScreenId): string {
  return `#${screen}`;
}

export function hashToScreen(hash: string): ScreenId | null {
  const clean = hash.replace(/^#\/?/, '').trim();
  const valid: ScreenId[] = [
    'splash',
    'home',
    'select',
    'calibration',
    'workout',
    'summary',
    'replay',
    'physio',
    'progress',
    'testlab',
    'settings',
  ];
  return (valid as string[]).includes(clean) ? (clean as ScreenId) : null;
}
