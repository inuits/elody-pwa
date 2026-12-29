import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Entity } from "@/generated-types/queries";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import MediafileNavigationArrows from "@/components/base/MediafileNavigationArrows.vue";
import ViewModesMedia from "../ViewModesMedia.vue";

const page = vi.hoisted(() => ({ next: vi.fn(), previous: vi.fn() }));

vi.mock("@/components/IIIFViewer.vue", () => ({ default: {} }));
vi.mock("@/components/RecropModal.vue", () => ({ default: {} }));
vi.mock("@/components/base/PDFViewer.vue", () => ({ default: {} }));
vi.mock("@/components/base/AudioAndVideoPlayer.vue", () => ({ default: {} }));
vi.mock("@/components/base/TextViewer.vue", () => ({
  default: {
    props: ["source"],
    template: `<p data-cy="shown">{{ source.id }}</p>`,
  },
}));
vi.mock("@/composables/useMediafileCrop", () => ({
  useMediafileCrop: () => ({ cropSizes: undefined, isCropModeEnabled: false }),
}));
vi.mock("@/composables/useMediafileRecrop", () => ({
  useMediafileRecrop: () => ({ canRecrop: false, isRecropModalOpen: false }),
}));
vi.mock("@/composables/useMediafileDownload", () => ({
  useMediafileDownload: () => ({ downloadMediafile: vi.fn() }),
}));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("@/components/library/usePaginationStore", () => ({
  PaginationStoreKey: "pagination",
}));

const context = "view-modes-media-test";
const textFile = (id: string) =>
  ({ id, intialValues: { mimetype: "text/plain" } }) as unknown as Entity;

const mountMode = (entities: Entity[], entitiesLoading = false) =>
  mount(ViewModesMedia, {
    props: { entities, entitiesLoading },
    global: {
      provide: { mediafileViewerContext: context, pagination: page },
      stubs: { unicon: true, SpinnerLoader: true },
      mocks: { $t: (key: string) => key },
    },
  });

const shown = (wrapper: ReturnType<typeof mountMode>) =>
  wrapper.find('[data-cy="shown"]').text();

beforeEach(() => {
  vi.clearAllMocks();
  const { mediafileSelectionState, addMediafileSelectionStateContext } =
    useEntityMediafileSelector();
  delete mediafileSelectionState.value[context];
  addMediafileSelectionStateContext(context);
});

describe("ViewModesMedia", () => {
  it("shows the first file and walks through the list with the arrows", async () => {
    const wrapper = mountMode([textFile("one"), textFile("two")]);
    expect(shown(wrapper)).toBe("one");

    await wrapper.findComponent(MediafileNavigationArrows).vm.$emit("next");
    expect(shown(wrapper)).toBe("two");

    await wrapper.findComponent(MediafileNavigationArrows).vm.$emit("previous");
    expect(shown(wrapper)).toBe("one");
  });

  it("asks for the next page after the last file and shows its first file", async () => {
    const wrapper = mountMode([textFile("one"), textFile("two")]);
    const arrows = wrapper.findComponent(MediafileNavigationArrows);
    await arrows.vm.$emit("next");
    await arrows.vm.$emit("next");
    expect(page.next).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ entities: [textFile("three"), textFile("four")] });
    expect(shown(wrapper)).toBe("three");
  });

  it("shows no file while the list is loading", () => {
    const wrapper = mountMode([textFile("one")], true);
    expect(wrapper.find('[data-cy="shown"]').exists()).toBe(false);
  });
});
