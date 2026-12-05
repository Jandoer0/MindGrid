export type Route =
  | { readonly name: 'catalog' }
  | { readonly name: 'stats' }
  | { readonly name: 'settings' }
  | { readonly name: 'play'; readonly sessionId: string };

export function readRoute(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '/stats') return { name: 'stats' };
  if (path === '/settings') return { name: 'settings' };
  if (path.startsWith('/play/')) {
    const sessionId = decodeURIComponent(path.slice('/play/'.length));
    if (sessionId) return { name: 'play', sessionId };
  }
  return { name: 'catalog' };
}

export function routeHash(route: Route): string {
  switch (route.name) {
    case 'catalog':
      return '#/';
    case 'stats':
      return '#/stats';
    case 'settings':
      return '#/settings';
    case 'play':
      return `#/play/${encodeURIComponent(route.sessionId)}`;
    default:
      return '#/';
  }
}

export function navigate(route: Route): void {
  window.location.hash = routeHash(route);
}
