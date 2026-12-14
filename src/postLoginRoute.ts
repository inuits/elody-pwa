const STORAGE_KEY = "elody_post_login_route";
const IGNORED_PATHS = ["/", "/unauthorized"];

export const POST_LOGIN_ROUTE_MAX_AGE_MS = 30 * 60 * 1000;

const isInternalPath = (path: unknown): path is string =>
  typeof path === "string" &&
  path.startsWith("/") &&
  !path.startsWith("//") &&
  !path.includes("\\");

const isWorthRemembering = (path: string): boolean =>
  isInternalPath(path) && !IGNORED_PATHS.includes(path.split(/[?#]/)[0]);

export const rememberPostLoginRoute = (path: string): void => {
  if (!isWorthRemembering(path)) return;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ path, at: Date.now() }));
};

export const takePostLoginRoute = (): string | undefined => {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);
  if (!stored) return undefined;
  try {
    const { path, at } = JSON.parse(stored);
    if (typeof at !== "number" || Date.now() - at > POST_LOGIN_ROUTE_MAX_AGE_MS)
      return undefined;
    return isWorthRemembering(path) ? path : undefined;
  } catch {
    return undefined;
  }
};
