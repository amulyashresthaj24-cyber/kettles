/**
 * Whether a nav href should stay highlighted for the current path.
 * Nested routes such as `/projects/view` keep the parent item active.
 */
export function isNavItemActive(
  pathname: string | null | undefined,
  href: string
): boolean {
  if (!pathname || !href) return false;
  if (pathname === href) return true;
  return pathname.startsWith(`${href}/`);
}
