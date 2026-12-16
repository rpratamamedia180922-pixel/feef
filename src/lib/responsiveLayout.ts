export const DESKTOP_NAV_MIN_WIDTH = 1024;

export function isMobileNavigationViewport(viewportWidth: number): boolean {
  return viewportWidth < DESKTOP_NAV_MIN_WIDTH;
}
