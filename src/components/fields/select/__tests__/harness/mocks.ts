import { ref } from "vue";
import { vi } from "vitest";

export const io = {
  locale: ref("en"),
  translations: {} as Record<string, Record<string, string>>,
  formattersSettings: {} as Record<string, unknown>,
  entitiesById: {} as Record<string, Record<string, unknown>>,
  getEntityById: vi.fn(async ({ variables }: any) => {
    if (io.missingIds.includes(variables.id))
      throw { graphQLErrors: [{ extensions: { response: { status: 404 } } }] };
    return { data: { Entity: io.entitiesById[variables.id] } };
  }),
  missingIds: [] as string[],
  createEntity: vi.fn(async ({ metadata }: any) => ({
    uuid: `NEW-${metadata?.[0]?.value ?? "x"}`,
  })),
  confirmAnswer: "confirm" as "confirm" | "cancel",
  confirm: vi.fn(async () => io.confirmAnswer),
  navigate: vi.fn(),
  reset() {
    io.locale.value = "en";
    io.translations = {};
    io.formattersSettings = {};
    io.entitiesById = {};
    io.missingIds = [];
    io.confirmAnswer = "confirm";
    io.getEntityById.mockClear();
    io.createEntity.mockClear();
    io.confirm.mockClear();
    io.navigate.mockClear();
  },
};

export const mainModule = {
  i18n: { global: { t: (key: string) => translate(key), locale: io.locale } },
  typeUrlMapping: { mapping: {}, reverseMapping: {} },
  apolloClient: { query: (args: any) => io.getEntityById(args) },
  auth: { isAuthenticated: ref(true) },
  get formattersSettings() {
    return io.formattersSettings;
  },
};

const translate = (key: string, args?: unknown[]) => {
  const text = io.translations[io.locale.value]?.[key] ?? key;
  return Array.isArray(args) && args.length
    ? `${text}(${args.join(",")})`
    : text;
};

export const i18nModule = {
  useI18n: () => ({
    t: translate,
    te: () => false,
    locale: io.locale,
  }),
};

export const manageEntitiesModule = {
  useManageEntities: () => ({ createEntity: io.createEntity }),
};

export const confirmModalModule = {
  useConfirmModal: () => ({ confirm: io.confirm }),
};

export const navigationModule = {
  useScopedEntityNavigation: () => ({ isScoped: false, navigate: io.navigate }),
};
