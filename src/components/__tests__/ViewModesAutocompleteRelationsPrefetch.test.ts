import { describe, it, expect, vi, beforeEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import { ref } from "vue";

const mocks = vi.hoisted(() => ({
  relatedOptions: [] as any[],
  loading: false,
  formattersSettings: {} as Record<string, unknown>,
  replaceRelationsFromSameType: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@/composables/useScopedEntityNavigation", () => ({
  useScopedEntityNavigation: () => ({
    isScoped: false,
    navigate: mocks.navigate,
  }),
}));

vi.mock("@/main", () => ({
  get formattersSettings() {
    return mocks.formattersSettings;
  },
}));

vi.mock("@/composables/useEntitySingle", () => ({
  default: () => ({ getEntityUuid: () => "entity-123" }),
}));

vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => ({ isEdit: ref(false) }),
}));

vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({
    getForm: vi.fn(),
    replaceRelationsFromSameType: mocks.replaceRelationsFromSameType,
    addRelations: vi.fn(),
    getRelationsBasedOnType: vi.fn(() => undefined),
  }),
}));

vi.mock("@/composables/useManageEntities", () => ({
  useManageEntities: () => ({ createEntity: vi.fn() }),
}));

vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({ confirm: vi.fn() }),
}));

vi.mock("@/helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/helpers")>();
  return {
    ...actual,
    getEntityIdFromRoute: () => undefined,
    getFormattersSettings: vi.fn().mockResolvedValue({}),
    getRouterLinkForEntityDetailPage: vi.fn(
      (id: string, entity: { type: string }, routeName: string) => ({
        id,
        type: entity.type,
        routeName,
      }),
    ),
    looksLikeEntityId: vi.fn(() => false),
    getEntityTitle: vi.fn(() => "title"),
  };
});

vi.mock("vue-router", () => ({
  useRouter: () => ({}),
}));

import ViewModesAutocompleteRelations from "../library/view-modes/ViewModesAutocompleteRelations.vue";

const createQuery = () => ({
  load: vi.fn().mockResolvedValue(undefined),
  search: vi.fn().mockResolvedValue(undefined),
  options: ref<any[]>([]),
  count: ref(0),
  loading: ref(mocks.loading),
});
let queries: Record<
  "options" | "links" | "lookup",
  ReturnType<typeof createQuery>
>;
const provideQueries = () => {
  queries = {
    options: createQuery(),
    links: createQuery(),
    lookup: createQuery(),
  };
  const { links } = queries;
  links.load.mockImplementation(async () => {
    links.options.value = mocks.relatedOptions;
  });
  return { RelationQueries: queries };
};

const getDefaultProps = () => ({
  modelValue: undefined,
  relationFilter: undefined,
  relationType: "refEpiDocTag",
  fromRelationType: "",
  formId: "form-1",
  disabled: false,
  mode: "create" as const,
  autoSelectable: false,
  isReadOnly: false,
});

const mountWith = (props: Record<string, unknown> = {}) =>
  shallowMount(ViewModesAutocompleteRelations, {
    props: { ...getDefaultProps(), ...props },
    global: { provide: provideQueries() },
  });

describe("ViewModesAutocompleteRelations prefetch on mount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prefetches all-entity options in create mode without autoSelectable", async () => {
    mountWith({ mode: "create", autoSelectable: false });
    await flushPromises();

    expect(queries.options.load).toHaveBeenCalledTimes(1);
  });

  it("loads the options once when a field is edited", async () => {
    mountWith({ mode: "edit", autoSelectable: false });
    await flushPromises();

    expect(queries.options.load).toHaveBeenCalledTimes(1);
  });

  it("loads no options for a read-only field", async () => {
    mountWith({ mode: "edit", isReadOnly: true, disabled: true });
    await flushPromises();

    expect(queries.options.load).not.toHaveBeenCalled();
  });

  it("still prefetches exactly once when autoSelectable is set (podiumnet autoselect path)", async () => {
    mountWith({
      mode: "create",
      autoSelectable: true,
      modelValue: "some-value",
    });
    await flushPromises();

    expect(queries.options.load).toHaveBeenCalledTimes(1);
  });
});

describe("ViewModesAutocompleteRelations read-only fallback to related options", () => {
  beforeEach(() => {
    mocks.relatedOptions = [];
    vi.clearAllMocks();
  });

  it("hands the autocomplete the related options as a plain array, not as a ref", async () => {
    mocks.relatedOptions = [
      { label: "Engels", value: "TAAL-1", __typename: "DropdownOption" },
    ];

    const wrapper = shallowMount(ViewModesAutocompleteRelations, {
      props: {
        ...getDefaultProps(),
        mode: "edit",
        isReadOnly: true,
        disabled: true,
        relationType: "refLanguages",
      },
      global: {
        provide: provideQueries(),
        stubs: {
          BaseInputAutocomplete: {
            name: "BaseInputAutocomplete",
            props: ["options"],
            template: "<div />",
          },
        },
      },
    });
    await flushPromises();

    const options = wrapper
      .findComponent({ name: "BaseInputAutocomplete" })
      .props("options");
    expect(Array.isArray(options)).toBe(true);
    expect(options).toEqual(mocks.relatedOptions);
  });

  it("never hands the autocomplete a ref when the related options helper is set up without results", async () => {
    const wrapper = shallowMount(ViewModesAutocompleteRelations, {
      props: {
        ...getDefaultProps(),
        mode: "edit",
        isReadOnly: true,
        disabled: true,
        relationType: "refLanguages",
      },
      global: {
        provide: provideQueries(),
        stubs: {
          BaseInputAutocomplete: {
            name: "BaseInputAutocomplete",
            props: ["options"],
            template: "<div />",
          },
        },
      },
    });
    await flushPromises();

    const options = wrapper
      .findComponent({ name: "BaseInputAutocomplete" })
      .props("options");
    expect(Array.isArray(options)).toBe(true);
  });
});

describe("ViewModesAutocompleteRelations in an inline editor", () => {
  beforeEach(() => {
    mocks.relatedOptions = [];
    vi.clearAllMocks();
  });

  const input = (wrapper: ReturnType<typeof mountWith>) =>
    wrapper.find("base-input-autocomplete-stub");

  it("hides an empty input outside editing, showing the empty value instead", async () => {
    const wrapper = mountWith({ mode: "edit" });
    await flushPromises();
    expect(input(wrapper).attributes("style")).toContain("display: none");
  });

  it("shows the input even when nothing is selected yet while editing in place", async () => {
    const wrapper = mountWith({ mode: "edit", editing: true });
    await flushPromises();
    expect(input(wrapper).attributes("style") ?? "").not.toContain(
      "display: none",
    );
    expect(wrapper.find("p").attributes("style")).toContain("display: none");
  });
});

describe("ViewModesAutocompleteRelations loading state", () => {
  beforeEach(() => {
    mocks.relatedOptions = [];
    vi.clearAllMocks();
  });

  it.each([true, false])(
    "passes the loading state to the dropdown's spinner (%s)",
    async (loading) => {
      mocks.loading = loading;
      const wrapper = mountWith({ mode: "edit", editing: true });
      await flushPromises();
      mocks.loading = false;
      expect(
        wrapper.find("base-input-autocomplete-stub").attributes("loading"),
      ).toBe(String(loading));
    },
  );
});

describe("ViewModesAutocompleteRelations chips as links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mountWithLinks = async (
    link: Record<string, unknown>,
    relationType: string,
  ) => {
    mocks.formattersSettings = { link };
    const wrapper = mountWith({ relationType, mode: "view", disabled: true });
    await flushPromises();
    return {
      autocomplete: wrapper.findComponent({ name: "BaseInputAutocomplete" }),
      goTo: mocks.navigate,
    };
  };
  const clickTag = async (autocomplete: any) => {
    autocomplete.vm.$emit("handleTagClick", { value: "org-1", label: "Org" });
    await flushPromises();
  };

  it("makes the chips links when a link setting names the relation type", async () => {
    const { autocomplete, goTo } = await mountWithLinks(
      { genre: { link: "/genres/$value", relationType: "refGenres" } },
      "refGenres",
    );
    expect(autocomplete.props("tagsAreLinks")).toBe(true);
    await clickTag(autocomplete);
    expect(goTo).toHaveBeenCalledWith({
      id: "org-1",
      type: "genre",
      routeName: "SingleEntity",
    });
  });

  it("keeps the chips plain when no link setting names the relation type", async () => {
    const { autocomplete, goTo } = await mountWithLinks(
      { genre: { link: "/genres/$value", relationType: "refGenres" } },
      "refVenues",
    );
    expect(autocomplete.props("tagsAreLinks")).toBe(false);
    await clickTag(autocomplete);
    expect(goTo).not.toHaveBeenCalled();
  });
});

describe("ViewModesAutocompleteRelations — entities picked in the picker (Blader…)", () => {
  const picked = (wrapper: any) =>
    wrapper
      .findComponent({ name: "BaseInputAutocomplete" })
      .props("modelValue");

  beforeEach(() => {
    mocks.relatedOptions = [{ label: "Gent", value: "v-1" }];
    mocks.replaceRelationsFromSameType.mockClear();
  });

  const mountEditing = async (selectType: "single" | "multi") => {
    const wrapper = mountWith({
      mode: "edit",
      isReadOnly: true,
      selectType,
      modelValue: [{ key: "v-1" }],
    });
    await flushPromises();
    return wrapper;
  };

  it("adds them as chips with their labels, next to the chosen ones", async () => {
    const wrapper = await mountEditing("multi");
    (wrapper.vm as any).addPicked([{ label: "Gent", value: "v-1" }]);
    (wrapper.vm as any).addPicked([
      { label: "Brugge", value: "v-2" },
      { label: "Gent", value: "v-1" },
    ]);
    await flushPromises();
    expect(picked(wrapper)).toEqual([
      { label: "Gent", value: "v-1" },
      { label: "Brugge", value: "v-2" },
    ]);
    expect(mocks.replaceRelationsFromSameType).toHaveBeenLastCalledWith(
      [
        expect.objectContaining({ id: "v-1" }),
        expect.objectContaining({ id: "v-2" }),
      ],
      "refEpiDocTag",
      "form-1",
      ["v-1"],
    );
  });

  it("replaces the choice of a single select", async () => {
    const wrapper = await mountEditing("single");
    (wrapper.vm as any).addPicked([{ label: "Brugge", value: "v-2" }]);
    await flushPromises();
    expect(picked(wrapper)).toEqual([{ label: "Brugge", value: "v-2" }]);
  });
});
