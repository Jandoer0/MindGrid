import { isProfileToken } from '../core/identity';

export type Route =
  | { readonly name: 'catalog' }
  | { readonly name: 'stats' }
  | { readonly name: 'settings' }
  | { readonly name: 'profile' }
  | { readonly name: 'online'; readonly game: string }
  | { readonly name: 'game'; readonly puzzleType: string }
  | { readonly name: 'play'; readonly sessionId: string };

export interface ParsedLocation {
  /** Токен пользователя из адреса; null, если адрес без него. */
  readonly token: string | null;
  readonly route: Route;
}

export function readLocation(pathname: string): ParsedLocation {
  const segments = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const first = segments[0];
  const token = isProfileToken(first) ? first : null;
  const rest = token ? segments.slice(1) : segments;

  if (rest.length === 0) return { token, route: { name: 'catalog' } };
  if (rest.length === 1) {
    switch (rest[0]) {
      case 'stats':
        return { token, route: { name: 'stats' } };
      case 'settings':
        return { token, route: { name: 'settings' } };
      case 'profile':
        return { token, route: { name: 'profile' } };
      case 'online':
        return { token, route: { name: 'online', game: 'battleship' } };
      default:
        return { token, route: { name: 'catalog' } };
    }
  }
  if (rest.length === 2 && rest[0] === 'online' && rest[1]) {
    return { token, route: { name: 'online', game: rest[1] } };
  }
  if (rest.length === 2 && rest[0] === 'play' && rest[1]) {
    return { token, route: { name: 'play', sessionId: rest[1] } };
  }
  if (rest.length === 2 && rest[0] === 'game' && rest[1]) {
    return { token, route: { name: 'game', puzzleType: rest[1] } };
  }
  return { token, route: { name: 'catalog' } };
}

export function pathFor(token: string, route: Route): string {
  const base = `/${token}`;
  switch (route.name) {
    case 'stats':
      return `${base}/stats`;
    case 'settings':
      return `${base}/settings`;
    case 'profile':
      return `${base}/profile`;
    case 'online':
      // Морской бой остаётся по короткому адресу: старые ссылки продолжают работать.
      return route.game === 'battleship'
        ? `${base}/online`
        : `${base}/online/${encodeURIComponent(route.game)}`;
    case 'game':
      return `${base}/game/${encodeURIComponent(route.puzzleType)}`;
    case 'play':
      return `${base}/play/${encodeURIComponent(route.sessionId)}`;
    default:
      return base;
  }
}

export function pushPath(path: string, replace = false): void {
  if (window.location.pathname === path) return;
  if (replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
}
