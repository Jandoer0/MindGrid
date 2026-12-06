import type { Route } from '../app/routing';
import { Icon, type IconName } from './Icons';

interface BottomNavProps {
  readonly route: Route;
  readonly onNavigate: (route: Route) => void;
}

const TABS: { route: Route; label: string; icon: IconName }[] = [
  { route: { name: 'catalog' }, label: 'Игры', icon: 'grid' },
  { route: { name: 'stats' }, label: 'Статистика', icon: 'chart' },
  { route: { name: 'profile' }, label: 'Профиль', icon: 'user' },
  { route: { name: 'settings' }, label: 'Настройки', icon: 'settings' },
];

export function BottomNav({ route, onNavigate }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Основная навигация">
      {TABS.map((tab) => {
        const active = route.name === tab.route.name;
        return (
          <button
            key={tab.label}
            type="button"
            className={`nav-button${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onNavigate(tab.route)}
          >
            <Icon name={tab.icon} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
