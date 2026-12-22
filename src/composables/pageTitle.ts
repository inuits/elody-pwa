import type { TranslationEntry } from "@/composables/useMultilingualField";

type Translate = (key: string) => string;

type TitleRoute = {
  params: Record<string, unknown>;
  meta: { breadcrumbs?: unknown };
};

type TitleRoot = {
  rootId?: string;
  rootRouteIds?: string[];
  rootTypes?: string[];
  rootTitle?: string | TranslationEntry[];
  typePillLabel?: { label?: string | string[]; translationKey?: string };
};

export const resolveTitle = (
  value: string | TranslationEntry[] | undefined,
  locale: string,
  t: Translate,
): string => {
  if (!value) return "";
  if (Array.isArray(value))
    return (
      value.find((entry) => entry.lang === locale)?.value ??
      value[0]?.value ??
      ""
    );
  return t(value);
};

const translated = (key: string, t: Translate): string => {
  const value = t(key);
  return value !== key ? value : "";
};

const resolveTypeLabel = (root: TitleRoot, t: Translate): string => {
  const pill = root.typePillLabel;
  const label = Array.isArray(pill?.label) ? pill.label[0] : pill?.label;
  const pillLabel =
    typeof label === "string" && pill?.translationKey
      ? translated(pill.translationKey.replace("$value", label), t)
      : "";
  if (pillLabel) return pillLabel;
  for (const type of root.rootTypes ?? []) {
    const typeLabel = translated(`types.${type}`, t);
    if (typeLabel) return typeLabel;
  }
  return "";
};

export const buildPageTitle = ({
  applicationTitle,
  route,
  root,
  t,
  locale,
}: {
  applicationTitle?: string;
  route: TitleRoute;
  root: TitleRoot;
  t: Translate;
  locale: string;
}): string => {
  const parts = [applicationTitle || "Elody"];
  const id = route.params.id;
  const breadcrumbs = route.meta.breadcrumbs as
    | { title?: string; overviewPage?: string }[]
    | undefined;

  const isRootEntity =
    !!id && (root.rootId === id || !!root.rootRouteIds?.includes(id as string));

  if (isRootEntity)
    parts.push(
      resolveTypeLabel(root, t),
      resolveTitle(root.rootTitle, locale, t),
    );
  else if (!id && breadcrumbs?.length) {
    const overview = breadcrumbs[breadcrumbs.length - 1];
    parts.push(
      resolveTitle(overview.title ?? overview.overviewPage, locale, t),
    );
  }

  return parts.filter(Boolean).join(" - ");
};
