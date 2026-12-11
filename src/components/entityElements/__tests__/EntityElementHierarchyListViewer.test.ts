import { describe, it, expect, vi, beforeEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import EntityElementHierarchyListViewer from "@/components/entityElements/EntityElementHierarchyListViewer.vue";

const mocks = vi.hoisted(() => ({
  getForm: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/main", () => ({ apolloClient: { query: mocks.query } }));
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: vi.fn(() => Promise.resolve({})) }),
}));
vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({ getForm: mocks.getForm }),
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const getWrapper = () =>
  shallowMount(EntityElementHierarchyListViewer, {
    props: {
      entityId: "I-1",
      element: {
        label: "hierarchy",
        isCollapsed: false,
        customQuery: "GetHierarchy",
        hierarchyRelationList: [
          { key: "isPartOf", entityType: "inscription" },
          { key: "isPartOf", entityType: "inscription" },
        ],
      } as any,
    },
    global: {
      stubs: {
        EntityElementWrapper: {
          template: "<div><slot name='content' /></div>",
        },
      },
    },
  });

describe("EntityElementHierarchyListViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows no results when the entity has no value for the first relation", async () => {
    mocks.getForm.mockReturnValue({ values: { relationValues: {} } });

    const wrapper = getWrapper();
    await flushPromises();

    expect(mocks.query).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("search.noresult");
  });

  it("stops at a parent that has no value for the next relation", async () => {
    mocks.getForm.mockReturnValue({
      values: { relationValues: { isPartOf: [{ key: "P-1" }] } },
    });
    mocks.query.mockResolvedValue({
      data: { Entity: { id: "P-1", relationValues: {} } },
    });

    getWrapper();
    await flushPromises();

    expect(mocks.query).toHaveBeenCalledTimes(1);
  });
});
