import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import PDFViewer from "@/components/base/PDFViewer.vue";

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: vi.fn(),
}));

const mediafileMock = vi.hoisted(() => ({ getMediafile: vi.fn() }));

vi.mock("@/composables/useGetMediafile", () => ({
  CacheStrategy: { noCache: "noCache" },
  useGetMediafile: () => mediafileMock,
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}));

const ViewerToolbarStub = {
  name: "ViewerToolbar",
  props: [
    "mode",
    "page",
    "pageCount",
    "mediafileId",
    "originalFilename",
    "floating",
    "zoomLevel",
  ],
  emits: ["fullscreen", "zoom-in", "reset"],
  template:
    '<div><button data-testid="fullscreen" @click="$emit(\'fullscreen\')" />' +
    '<button data-testid="zoom-in" @click="$emit(\'zoom-in\')" />' +
    '<button data-testid="reset" @click="$emit(\'reset\')" /></div>',
};

const getWrapper = () =>
  mount(PDFViewer, {
    props: { source: null },
    global: {
      stubs: { ViewerToolbar: ViewerToolbarStub, SpinnerLoader: true },
    },
  });

describe("PDFViewer - toolbar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the shared viewer toolbar in pdf mode", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    const toolbar = wrapper.findComponent(ViewerToolbarStub);
    expect(toolbar.props("mode")).toBe("pdf");
  });

  it("shows its zoom in the toolbar and goes back to 100% on reset", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    const toolbar = () => wrapper.findComponent(ViewerToolbarStub);
    expect(toolbar().props("zoomLevel")).toBe(100);
    await wrapper.find('[data-testid="zoom-in"]').trigger("click");
    expect(toolbar().props("zoomLevel")).toBe(120);
    await wrapper.find('[data-testid="reset"]').trigger("click");
    expect(toolbar().props("zoomLevel")).toBe(100);
  });

  it("floats the toolbar over the page, like the image viewer", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.findComponent(ViewerToolbarStub).props("floating")).toBe(
      true,
    );
  });

  it("puts the viewer in fullscreen when the toolbar asks", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    const requestFullscreen = vi.fn(() => Promise.resolve());
    (wrapper.element as HTMLElement).requestFullscreen = requestFullscreen;
    await wrapper.find('[data-testid="fullscreen"]').trigger("click");
    expect(requestFullscreen).toHaveBeenCalledOnce();
  });

  it("announces fullscreen in a status region", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => wrapper.element,
    });
    document.dispatchEvent(new Event("fullscreenchange"));
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[role="status"]').text()).toBe(
      "media-viewer.fullscreen-on",
    );
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
  });
});

describe("PDFViewer - download name", () => {
  it("passes the mediafile's original filename to the toolbar", async () => {
    const wrapper = mount(PDFViewer, {
      props: {
        source: {
          id: "mediafile-1",
          intialValues: { original_filename: "doc.pdf" },
        },
      },
      global: {
        stubs: { ViewerToolbar: ViewerToolbarStub, SpinnerLoader: true },
      },
    });
    await flushPromises();
    expect(
      wrapper.findComponent(ViewerToolbarStub).props("originalFilename"),
    ).toBe("doc.pdf");
  });
});

describe("PDFViewer - links", () => {
  const pageRef = { num: 9, gen: 0 };
  const annotationsByPage: Record<number, any[]> = {
    1: [
      { subtype: "Link", rect: [10, 20, 110, 40], url: "https://example.org/" },
      {
        subtype: "Link",
        rect: [10, 50, 110, 70],
        dest: [pageRef, { name: "XYZ" }],
      },
      { subtype: "Link", rect: [10, 80, 110, 100], dest: "chapter-2" },
      { subtype: "Link", rect: [10, 110, 110, 130] },
      { subtype: "Text", rect: [0, 0, 1, 1] },
    ],
    5: [],
  };

  beforeEach(async () => {
    const pdfjs = await import("pdfjs-dist");
    const doc = {
      numPages: 10,
      getPage: vi.fn(async (num: number) => ({
        getViewport: () => ({
          width: 200,
          height: 300,
          convertToViewportRectangle: ([x1, y1, x2, y2]: number[]) => [
            x1,
            300 - y1,
            x2,
            300 - y2,
          ],
        }),
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
        getAnnotations: async () => annotationsByPage[num] ?? [],
      })),
      getDestination: vi.fn(async () => [{ num: 3, gen: 0 }, { name: "Fit" }]),
      getPageIndex: vi.fn(async (ref: { num: number }) =>
        ref.num === 9 ? 4 : 1,
      ),
    };
    vi.mocked(pdfjs.getDocument).mockReturnValue({
      promise: Promise.resolve(doc),
    } as any);
    mediafileMock.getMediafile.mockResolvedValue({
      ok: true,
      blob: async () => new Blob(),
    });
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as any;
    URL.createObjectURL = vi.fn(() => "blob:pdf");
    URL.revokeObjectURL = vi.fn();
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    } as any;
  });

  const getLinkWrapper = async () => {
    const wrapper = mount(PDFViewer, {
      props: { source: { id: "mediafile-1" } },
      global: {
        stubs: { ViewerToolbar: ViewerToolbarStub, SpinnerLoader: true },
      },
    });
    await flushPromises();
    return wrapper;
  };

  it("opens web links from the page in a new tab", async () => {
    const wrapper = await getLinkWrapper();
    const link = wrapper.find('a[href="https://example.org/"]');
    expect(link.attributes("target")).toBe("_blank");
    expect(link.attributes("rel")).toBe("noopener noreferrer");
  });

  it("places a link over its area on the page", async () => {
    const wrapper = await getLinkWrapper();
    const style = wrapper
      .find('a[href="https://example.org/"]')
      .attributes("style");
    expect(style).toContain("left: 10px");
    expect(style).toContain("top: 260px");
    expect(style).toContain("width: 100px");
    expect(style).toContain("height: 20px");
  });

  it("goes to the linked page when an internal link is clicked", async () => {
    const wrapper = await getLinkWrapper();
    await wrapper.find('[aria-label="Go to page 5"]').trigger("click");
    await flushPromises();
    expect(wrapper.findComponent(ViewerToolbarStub).props("page")).toBe(5);
  });

  it("resolves named destinations to their page", async () => {
    const wrapper = await getLinkWrapper();
    expect(wrapper.find('[aria-label="Go to page 2"]').exists()).toBe(true);
  });

  it("skips link areas without a target", async () => {
    const wrapper = await getLinkWrapper();
    expect(wrapper.findAll("[data-pdf-link]")).toHaveLength(3);
  });

  it("shows the links of the new page after navigating", async () => {
    const wrapper = await getLinkWrapper();
    await wrapper.find('[aria-label="Go to page 5"]').trigger("click");
    await flushPromises();
    expect(wrapper.findAll("[data-pdf-link]")).toHaveLength(0);
  });
});
