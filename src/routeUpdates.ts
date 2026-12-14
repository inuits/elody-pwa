export const isQueryOnlyRouteUpdate = (
  to: { path: string },
  from: { path: string },
): boolean => to.path === from.path;
