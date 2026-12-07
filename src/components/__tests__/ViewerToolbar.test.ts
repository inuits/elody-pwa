import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import ViewerToolbar from "@/components/ViewerToolbar.vue";
import MediafileNavigationArrows from "@/components/base/MediafileNavigationArrows.vue";
import { ModalStyle, TypeModals } from "@/generated-types/queries";

const mocks = vi.hoisted(() => ({
  openModal: vi.fn(),
  isSelectable: vi.fn(() => false),
  downloadMediafile: vi.fn(),
}));

vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ openModal: mocks.openModal }),
}));

vi.mock("@/composables/useMediafileCrop", () => ({
  useMediafileCrop: () => ({ isSelectable: mocks.isSelectable }),
}));

vi.mock("@/composables/useMediafileDownload", async () => {
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  return {
    useMediafileDownload: () => ({
      downloadMediafile: mocks.downloadMediafile,
      downloadLoading: ref(false),
    }),
  };
});

vi.mock("@/types", () => ({
  Unicons: new Proxy({}, { get: (_t, name) => ({ name: String(name) }) }),
}));

const getDefaultProps = () => ({
  originalFilename: "original-test.jpg",
  mediafileId: "mediafile-1",
  imageFilename: "display-test.jpg",
  dimensions: { width: 1200, height: 800 },
  enableSelection: false,
});

const getWrapper = (props: Record<string, unknown> = getDefaultProps()) =>
  mount(ViewerToolbar, {
    props,
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        BaseTooltip: {
          props: ["position", "enableAutoPlacement", "showDelay"],
          template:
            '<div class="tooltip-stub" :data-position="position" :data-auto="String(enableAutoPlacement)" :data-delay="String(showDelay)"><slot name="activator" :on="{}" /><span class="tooltip-text"><slot /></span></div>',
        },
        SpinnerLoader: { template: "<div />" },
        unicon: {
          template: '<span :data-icon-name="name" />',
          props: ["name", "height"],
        },
      },
    },
  });

describe("ViewerToolbar - open IIIF operations modal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens the global IIIF operations modal and passes the viewer's data through the store", async () => {
    const wrapper = getWrapper();

    await wrapper
      .find('[data-testid="open-iiif-operations-modal"]')
      .trigger("click");

    expect(mocks.openModal).toHaveBeenCalledTimes(1);
    const call = mocks.openModal.mock.calls[0];
    expect(call[0]).toBe(TypeModals.IiifOperationsModal);
    expect(call[1]).toBe(ModalStyle.Center);
    // the viewer-specific data must be carried in the modal-type-specific info
    const modalTypeSpecificInfo = call[call.length - 1];
    expect(modalTypeSpecificInfo).toMatchObject({
      fileName: "display-test.jpg",
      originalFilename: "original-test.jpg",
      dimensions: { width: 1200, height: 800 },
    });
  });
});

describe("ViewerToolbar - logo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const logo = {
    src: "/a-logo.svg",
    href: "https://dams.antwerpen.be/assets/813ef4f8",
    alt: "Stad Antwerpen",
  };

  it("does not render a logo link when no logo is provided", () => {
    const wrapper = getWrapper();
    expect(wrapper.find('[data-testid="viewer-toolbar-logo"]').exists()).toBe(
      false,
    );
  });

  it("renders the logo image and link when a logo is provided", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), logo });

    const link = wrapper.find('[data-testid="viewer-toolbar-logo"]');
    expect(link.exists()).toBe(true);
    expect(link.attributes("href")).toBe(logo.href);
    expect(link.find("img").attributes("src")).toBe(logo.src);
    expect(link.find("img").attributes("alt")).toBe(logo.alt);
  });

  it("opens the logo link in a new tab safely", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), logo });

    const link = wrapper.find('[data-testid="viewer-toolbar-logo"]');
    expect(link.attributes("target")).toBe("_blank");
    expect(link.attributes("rel")).toBe("noopener noreferrer");
  });

  it("renders the logo as the first button in the left toolbar group", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), logo });

    const firstControl = wrapper
      .findAll("button, a[data-testid='viewer-toolbar-logo']")
      .at(0);
    expect(firstControl?.attributes("data-testid")).toBe("viewer-toolbar-logo");
  });
});

describe("ViewerToolbar - toggle original/cropped view button", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not render the toggle button when hasCropData is false", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), hasCropData: false });
    expect(wrapper.find('[data-testid="toggle-crop-view"]').exists()).toBe(
      false,
    );
  });

  it("renders the toggle button when hasCropData is true", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), hasCropData: true });
    expect(wrapper.find('[data-testid="toggle-crop-view"]').exists()).toBe(
      true,
    );
  });

  it("emits toggle-crop-view when clicked", async () => {
    const wrapper = getWrapper({ ...getDefaultProps(), hasCropData: true });
    await wrapper.find('[data-testid="toggle-crop-view"]').trigger("click");
    expect(wrapper.emitted("toggle-crop-view")).toHaveLength(1);
  });

  it("renders as a text button showing show-original when currently showing the crop", () => {
    const wrapper = getWrapper({
      ...getDefaultProps(),
      hasCropData: true,
      showingCropped: true,
    });
    expect(wrapper.find('[data-testid="toggle-crop-view"]').text()).toBe(
      "tooltip.media-viewer.show-original",
    );
  });

  it("renders as a text button showing show-cropped when currently showing the original", () => {
    const wrapper = getWrapper({
      ...getDefaultProps(),
      hasCropData: true,
      showingCropped: false,
    });
    expect(wrapper.find('[data-testid="toggle-crop-view"]').text()).toBe(
      "tooltip.media-viewer.show-cropped",
    );
  });
});

describe("ViewerToolbar - open recrop modal button", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not render the recrop button when canRecrop is false", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), canRecrop: false });
    expect(wrapper.find('[data-testid="open-recrop-modal"]').exists()).toBe(
      false,
    );
  });

  it("renders the recrop button when canRecrop is true", () => {
    const wrapper = getWrapper({ ...getDefaultProps(), canRecrop: true });
    expect(wrapper.find('[data-testid="open-recrop-modal"]').exists()).toBe(
      true,
    );
  });

  it("emits open-recrop-modal when clicked", async () => {
    const wrapper = getWrapper({ ...getDefaultProps(), canRecrop: true });
    await wrapper.find('[data-testid="open-recrop-modal"]').trigger("click");
    expect(wrapper.emitted("open-recrop-modal")).toHaveLength(1);
  });

  it("uses the same crop icon as the draw-crop-selection button", () => {
    const wrapper = getWrapper({
      ...getDefaultProps(),
      canRecrop: true,
      enableSelection: true,
    });
    const drawIcon = wrapper.find(
      '[data-testid="draw-crop-selection"] [data-icon-name]',
    );
    const recropIcon = wrapper.find(
      '[data-testid="open-recrop-modal"] [data-icon-name]',
    );
    expect(recropIcon.attributes("data-icon-name")).toBe("Crop");
    expect(recropIcon.attributes("data-icon-name")).toBe(
      drawIcon.attributes("data-icon-name"),
    );
  });
});

describe("ViewerToolbar - existing crop/cancel buttons, and the isRecropModal bypass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("still gates the existing crop/cancel buttons on enableSelection only", () => {
    const wrapper = getWrapper({
      ...getDefaultProps(),
      enableSelection: true,
      hasCropData: true,
      canRecrop: true,
    });
    expect(wrapper.find('[data-testid="draw-crop-selection"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="cancel-crop-selection"]').exists()).toBe(
      true,
    );
  });

  it("enables the draw/cancel crop buttons when isRecropModal is true, even when the mediafile isn't enqueued in the add-flow picker", () => {
    mocks.isSelectable.mockReturnValue(false);

    const wrapper = getWrapper({
      ...getDefaultProps(),
      enableSelection: true,
      isRecropModal: true,
    });

    expect(
      wrapper
        .find('[data-testid="draw-crop-selection"]')
        .attributes("disabled"),
    ).toBeUndefined();
    expect(
      wrapper
        .find('[data-testid="cancel-crop-selection"]')
        .attributes("disabled"),
    ).toBeUndefined();
  });

  it("still disables the draw/cancel crop buttons outside of the recrop modal when the mediafile isn't enqueued (add-flow behavior unchanged)", () => {
    mocks.isSelectable.mockReturnValue(false);

    const wrapper = getWrapper({
      ...getDefaultProps(),
      enableSelection: true,
      isRecropModal: false,
    });

    expect(
      wrapper
        .find('[data-testid="draw-crop-selection"]')
        .attributes("disabled"),
    ).toBeDefined();
  });
});

describe("ViewerToolbar - shared toolbar shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const allControlsProps = () => ({
    ...getDefaultProps(),
    enableSelection: true,
    canRecrop: true,
    hasCropData: true,
  });

  it("is a named toolbar", () => {
    const wrapper = getWrapper();
    const toolbar = wrapper.find('[role="toolbar"]');
    expect(toolbar.exists()).toBe(true);
    expect(toolbar.attributes("aria-label")).toBe("media-viewer.toolbar");
  });

  it("gives every button an accessible name", () => {
    const wrapper = getWrapper(allControlsProps());
    const unnamed = wrapper
      .findAll("button")
      .filter((b) => !b.attributes("aria-label") && !b.text().trim());
    expect(unnamed).toHaveLength(0);
  });

  it("names the download button", () => {
    const wrapper = getWrapper();
    expect(
      wrapper.find('[data-testid="viewer-download"]').attributes("aria-label"),
    ).toBe("media-viewer.download");
  });

  it("renders a rotate button and hands its element to the viewer", () => {
    const wrapper = getWrapper();
    const rotate = wrapper.find('[data-testid="viewer-rotate"]');
    expect(rotate.attributes("aria-label")).toBe("media-viewer.rotate");
    expect(wrapper.emitted("update:rotate")?.[0][0]).toBe(rotate.element);
  });

  it("names the navigation slot's file arrows", () => {
    const wrapper = mount(ViewerToolbar, {
      props: getDefaultProps(),
      slots: {
        navigation: "<MediafileNavigationArrows />",
      },
      global: {
        mocks: { $t: (key: string) => key },
        components: { MediafileNavigationArrows },
        stubs: {
          BaseTooltip: true,
          SpinnerLoader: true,
          unicon: true,
        },
      },
    });
    expect(
      wrapper
        .find('[data-testid="nav-prev-mediafile"]')
        .attributes("aria-label"),
    ).toBe("media-viewer.previous-file");
    expect(
      wrapper
        .find('[data-testid="nav-next-mediafile"]')
        .attributes("aria-label"),
    ).toBe("media-viewer.next-file");
  });
});

describe("ViewerToolbar - pdf mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const pdfProps = (page = 3, pageCount = 12) => ({
    mode: "pdf" as const,
    mediafileId: "mediafile-1",
    originalFilename: "doc.pdf",
    page,
    pageCount,
  });
  const byLabel = (wrapper: ReturnType<typeof getWrapper>, label: string) =>
    wrapper.find(`[aria-label="${label}"]`);

  it("shows zoom, fullscreen, download and page navigation, and no image-only controls", () => {
    const wrapper = getWrapper(pdfProps() as any);
    const names = wrapper
      .findAll("button, input")
      .map((el) => el.attributes("aria-label") || el.text().trim());
    expect(names).toEqual([
      "media-viewer.zoom-out",
      "media-viewer.zoom-in",
      "media-viewer.download",
      "media-viewer.previous-page",
      "pagination.page-number",
      "media-viewer.next-page",
      "media-viewer.fullscreen",
    ]);
  });

  it("leaves out the page navigation for a one-page pdf", () => {
    const wrapper = getWrapper(pdfProps(1, 1) as any);
    expect(byLabel(wrapper, "pagination.page-number").exists()).toBe(false);
    expect(byLabel(wrapper, "media-viewer.next-page").exists()).toBe(false);
  });

  it("emits zoom and fullscreen requests", async () => {
    const wrapper = getWrapper(pdfProps() as any);
    await byLabel(wrapper, "media-viewer.zoom-in").trigger("click");
    await byLabel(wrapper, "media-viewer.zoom-out").trigger("click");
    await byLabel(wrapper, "media-viewer.fullscreen").trigger("click");
    expect(wrapper.emitted("zoom-in")).toHaveLength(1);
    expect(wrapper.emitted("zoom-out")).toHaveLength(1);
    expect(wrapper.emitted("fullscreen")).toHaveLength(1);
  });

  it("shows the current page and the page count", () => {
    const wrapper = getWrapper(pdfProps() as any);
    const input = byLabel(wrapper, "pagination.page-number");
    expect((input.element as HTMLInputElement).value).toBe("3");
    expect(wrapper.text()).toContain("/ 12");
  });

  it("steps to the previous and next page", async () => {
    const wrapper = getWrapper(pdfProps() as any);
    await byLabel(wrapper, "media-viewer.previous-page").trigger("click");
    await byLabel(wrapper, "media-viewer.next-page").trigger("click");
    expect(wrapper.emitted("change-page")).toEqual([[2], [4]]);
  });

  it("disables the arrows at the first and last page", () => {
    const first = getWrapper(pdfProps(1, 2) as any);
    expect(
      byLabel(first, "media-viewer.previous-page").attributes("disabled"),
    ).toBeDefined();
    const last = getWrapper(pdfProps(2, 2) as any);
    expect(
      byLabel(last, "media-viewer.next-page").attributes("disabled"),
    ).toBeDefined();
  });

  it("clamps a typed page into range", async () => {
    const wrapper = getWrapper(pdfProps() as any);
    const input = byLabel(wrapper, "pagination.page-number");
    await input.setValue("99");
    expect(wrapper.emitted("change-page")).toEqual([[12]]);
    expect((input.element as HTMLInputElement).value).toBe("12");
  });
});

describe("ViewerToolbar - text mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows only zoom and download", () => {
    const wrapper = getWrapper({
      mode: "text",
      mediafileId: "mediafile-1",
      originalFilename: "notes.txt",
    } as any);
    const names = wrapper
      .findAll("button, input")
      .map((el) => el.attributes("aria-label") || el.text().trim());
    expect(names).toEqual([
      "media-viewer.zoom-out",
      "media-viewer.zoom-in",
      "media-viewer.download",
    ]);
  });
});

describe("ViewerToolbar - av mode", () => {
  const names = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper
      .findAll("button, input")
      .map((el) => el.attributes("aria-label") || el.text().trim());

  it("carries the transport, then speed, download and fullscreen for a video", () => {
    const wrapper = getWrapper({
      mode: "av",
      mediafileId: "mediafile-1",
      originalFilename: "clip.mp4",
      canFullscreen: true,
    } as any);
    expect(names(wrapper)).toEqual([
      "media-viewer.play",
      "media-viewer.seek",
      "media-viewer.mute",
      "media-viewer.playback-speed",
      "media-viewer.download",
      "media-viewer.fullscreen",
    ]);
  });

  it("has no fullscreen for audio", () => {
    const wrapper = getWrapper({ mode: "av", canFullscreen: false } as any);
    expect(names(wrapper)).not.toContain("media-viewer.fullscreen");
  });
});

describe("ViewerToolbar floating over the image", () => {
  const floating = (extra: Record<string, unknown> = {}) =>
    getWrapper({ ...getDefaultProps(), floating: true, ...extra });

  it("is a capsule, not a bar across the viewer", () => {
    const toolbar = floating().find('[role="toolbar"]');
    expect(toolbar.classes()).toEqual(
      expect.arrayContaining(["rounded-pill", "shadow-overlay"]),
    );
    expect(toolbar.classes()).not.toContain("w-full");
  });

  it("leaves the cropped/original choice to the viewer", () => {
    expect(
      floating({ hasCropData: true })
        .find('[data-testid="toggle-crop-view"]')
        .exists(),
    ).toBe(false);
  });

  it("shows no file arrows: the viewer puts them on the image edges", () => {
    const wrapper = mount(ViewerToolbar, {
      props: { ...getDefaultProps(), floating: true },
      slots: { navigation: '<span data-testid="arrows" />' },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: { BaseTooltip: true, SpinnerLoader: true, unicon: true },
      },
    });
    expect(wrapper.find('[data-testid="arrows"]').exists()).toBe(false);
  });

  it("drops the Reset button: the zoom readout resets the view", () => {
    expect(floating().find('[data-testid="viewer-reset"]').exists()).toBe(
      false,
    );
  });

  it("shows the zoom between zoom out and zoom in, and resets on click", async () => {
    const wrapper = floating({ zoomLevel: 45 });
    const readout = wrapper.find('[data-testid="viewer-zoom-level"]');
    expect(readout.text()).toBe("45%");
    expect(readout.attributes("aria-label")).toBe("entity.reset-viewer");
    const labels = wrapper
      .findAll("button")
      .map((button) => button.attributes("aria-label"));
    expect(labels.indexOf("media-viewer.zoom-out")).toBe(
      labels.indexOf("entity.reset-viewer") - 1,
    );
    expect(labels.indexOf("media-viewer.zoom-in")).toBe(
      labels.indexOf("entity.reset-viewer") + 1,
    );
    await readout.trigger("click");
    expect(wrapper.emitted("reset")).toHaveLength(1);
  });

  it("shows no zoom readout before the viewer reports a zoom", () => {
    expect(floating().find('[data-testid="viewer-zoom-level"]').exists()).toBe(
      false,
    );
  });

  it("puts fullscreen last", () => {
    const labels = floating({ zoomLevel: 100 })
      .findAll("button")
      .map((button) => button.attributes("aria-label"));
    expect(labels.at(-1)).toBe("media-viewer.fullscreen");
  });

  it("keeps download in the floating tools", () => {
    expect(floating().find('[data-testid="viewer-download"]').exists()).toBe(
      true,
    );
  });
});

describe("ViewerToolbar - every icon button explains itself", () => {
  const iconButtons = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper
      .findAll("button.viewer-button")
      .filter((button) => !button.classes("viewer-button--text"));

  it.each([
    ["image", { floating: true, canRecrop: true, enableSelection: true }],
    ["image", { floating: false }],
    ["pdf", { page: 2, pageCount: 3 }],
    ["text", {}],
    ["av", {}],
  ])("in %s mode with a tooltip", (mode, extra) => {
    const wrapper = getWrapper({ ...getDefaultProps(), mode, ...extra });
    const buttons = iconButtons(wrapper);

    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      const tooltip = button.element.closest(".tooltip-stub");
      expect(tooltip, button.attributes("aria-label")).not.toBeNull();
      expect(button.attributes("title")).toBeUndefined();
      expect(tooltip?.getAttribute("data-auto")).toBe("false");
      expect(tooltip?.getAttribute("data-delay")).toBe("0");
      expect(tooltip?.getAttribute("data-position")).toMatch(/^top/);
    }
  });
});

describe("ViewerToolbar - audio and video", () => {
  const av = (extra: Record<string, unknown> = {}) =>
    getWrapper({ ...getDefaultProps(), mode: "av", floating: true, ...extra });

  it("floats at the bottom like the other modes", () => {
    const classes = av().find('[role="toolbar"]').classes();
    expect(classes).toContain("bottom-(--viewer-float-offset)");
    expect(classes).not.toContain("top-(--viewer-float-offset)");
  });

  it("shows play or pause and asks to toggle", async () => {
    const wrapper = av({ playing: false });
    const play = wrapper.find('[data-testid="viewer-play"]');
    expect(play.attributes("aria-label")).toBe("media-viewer.play");
    await play.trigger("click");
    expect(wrapper.emitted("toggle-play")).toHaveLength(1);
    expect(
      av({ playing: true })
        .find('[data-testid="viewer-play"]')
        .attributes("aria-label"),
    ).toBe("media-viewer.pause");
  });

  it("shows the elapsed time and the duration", () => {
    const time = av({ currentTime: 65, duration: 3725 }).find(
      '[data-testid="viewer-time"]',
    );
    expect(time.text()).toBe("1:05 / 1:02:05");
    expect(time.classes()).toContain("tabular-nums");
  });

  it("seeks with a labelled slider", async () => {
    const wrapper = av({ currentTime: 10, duration: 30 });
    const seek = wrapper.find<HTMLInputElement>('[data-testid="viewer-seek"]');
    expect(seek.attributes("type")).toBe("range");
    expect(seek.attributes("max")).toBe("30");
    expect(seek.element.value).toBe("10");
    expect(seek.attributes("aria-valuetext")).toBe("0:10 / 0:30");
    await seek.setValue("20");
    expect(wrapper.emitted("seek")?.at(-1)).toEqual([20]);
  });

  it("mutes and unmutes", async () => {
    const wrapper = av({ muted: false });
    const mute = wrapper.find('[data-testid="viewer-mute"]');
    expect(mute.attributes("aria-label")).toBe("media-viewer.mute");
    expect(mute.attributes("aria-pressed")).toBe("false");
    await mute.trigger("click");
    expect(wrapper.emitted("toggle-mute")).toHaveLength(1);
    expect(
      av({ muted: true })
        .find('[data-testid="viewer-mute"]')
        .attributes("aria-label"),
    ).toBe("media-viewer.unmute");
  });

  it("asks for fullscreen for a video", async () => {
    const wrapper = av({ canFullscreen: true });
    await wrapper
      .find('[aria-label="media-viewer.fullscreen"]')
      .trigger("click");
    expect(wrapper.emitted("fullscreen")).toHaveLength(1);
  });

  it("shows the playback speed and steps to the next one", async () => {
    const wrapper = av({ playbackRate: 1 });
    const speed = wrapper.find('[data-testid="viewer-speed"]');

    expect(speed.text()).toBe("1×");
    await speed.trigger("click");
    expect(wrapper.emitted("update:playbackRate")?.[0]).toEqual([1.25]);
  });

  it("goes back to the slowest speed after the fastest", async () => {
    const wrapper = av({ playbackRate: 2 });
    await wrapper.find('[data-testid="viewer-speed"]').trigger("click");
    expect(wrapper.emitted("update:playbackRate")?.[0]).toEqual([0.5]);
  });

  it("offers no speed outside audio and video", () => {
    expect(
      getWrapper({ ...getDefaultProps(), floating: true })
        .find('[data-testid="viewer-speed"]')
        .exists(),
    ).toBe(false);
  });
});

describe("ViewerToolbar floating - folds tools into More as the viewer narrows", () => {
  const REM = 16;
  let resize: ((width: number) => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.style.fontSize = `${REM}px`;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = (width) =>
            callback(
              [{ contentRect: { width } } as ResizeObserverEntry],
              this as unknown as ResizeObserver,
            );
        }
        observe() {}
        disconnect() {}
      },
    );
  });

  const mountAt = async (
    width: number | undefined,
    extra: Record<string, unknown> = {},
  ) => {
    const wrapper = mount(ViewerToolbar, {
      props: {
        ...getDefaultProps(),
        floating: true,
        canRecrop: true,
        ...extra,
      },
      attachTo: document.body,
      global: {
        mocks: { $t: (key: string) => key, $te: () => true },
        stubs: {
          BaseTooltip: {
            template:
              '<div class="tooltip-stub"><slot name="activator" :on="{}" /><slot /></div>',
          },
          SpinnerLoader: { template: "<div />" },
          unicon: { template: "<i />" },
          BaseContextMenu: {
            template: '<div class="menu-stub"><slot /></div>',
          },
          BaseContextMenuItem: {
            props: ["label", "icon"],
            emits: ["clicked"],
            template:
              '<button class="menu-item" @click="$emit(\'clicked\')">{{ label }}</button>',
          },
        },
      },
    });
    if (width !== undefined) resize?.(width);
    await wrapper.vm.$nextTick();
    return wrapper;
  };
  const has = (wrapper: Awaited<ReturnType<typeof mountAt>>, id: string) =>
    wrapper.find(`[data-testid="${id}"]`).exists();
  const menu = (wrapper: Awaited<ReturnType<typeof mountAt>>) =>
    wrapper.findAll(".menu-item").map((item) => item.text());

  it("shows every tool and no More when the viewer is wide", async () => {
    const wrapper = await mountAt(50 * REM);
    expect(has(wrapper, "viewer-rotate")).toBe(true);
    expect(has(wrapper, "viewer-more")).toBe(false);
  });

  it("moves rotate and image operations into More first", async () => {
    const wrapper = await mountAt(35 * REM);
    expect(has(wrapper, "viewer-rotate")).toBe(false);
    expect(has(wrapper, "open-iiif-operations-modal")).toBe(false);
    expect(has(wrapper, "viewer-download")).toBe(true);
    expect(menu(wrapper)).toEqual([
      "media-viewer.rotate",
      "iiif-operations-modal.title",
    ]);
  });

  it("then download and recrop, keeping zoom and fullscreen inline", async () => {
    const wrapper = await mountAt(20 * REM);
    expect(has(wrapper, "viewer-download")).toBe(false);
    expect(has(wrapper, "open-recrop-modal")).toBe(false);
    expect(wrapper.find('[aria-label="media-viewer.zoom-in"]').exists()).toBe(
      true,
    );
    expect(menu(wrapper)).toEqual([
      "media-viewer.rotate",
      "iiif-operations-modal.title",
      "media-viewer.download",
      "tooltip.media-viewer.recrop",
    ]);
  });

  it("labels its More trigger and marks the menu it opens", async () => {
    const more = (await mountAt(20 * REM)).find('[data-testid="viewer-more"]');
    expect(more.text()).toContain("media-viewer.more");
    expect(more.attributes("aria-haspopup")).toBe("menu");
    expect(more.attributes("aria-expanded")).toBe("false");
  });

  it("runs the tools from the menu", async () => {
    const wrapper = await mountAt(20 * REM);
    const item = (label: string) =>
      wrapper.findAll(".menu-item").find((entry) => entry.text() === label)!;
    await item("media-viewer.rotate").trigger("click");
    await item("media-viewer.download").trigger("click");
    await item("tooltip.media-viewer.recrop").trigger("click");
    expect(wrapper.emitted("rotate")).toHaveLength(1);
    expect(wrapper.emitted("open-recrop-modal")).toHaveLength(1);
    expect(mocks.downloadMediafile).toHaveBeenCalledWith(
      "mediafile-1",
      "original-test.jpg",
    );
  });

  it("rotates through the viewer when floating", async () => {
    const wrapper = await mountAt(50 * REM);
    await wrapper.find('[data-testid="viewer-rotate"]').trigger("click");
    expect(wrapper.emitted("rotate")).toHaveLength(1);
  });

  it("keeps the full bar outside the floating capsule", async () => {
    const wrapper = await mountAt(20 * REM, { floating: false });
    expect(has(wrapper, "viewer-rotate")).toBe(true);
    expect(has(wrapper, "viewer-more")).toBe(false);
  });
});

describe("ViewerToolbar floating - hides when idle", () => {
  let stage: HTMLElement;
  const mountOn = (extra: Record<string, unknown> = {}) => {
    stage = document.createElement("div");
    document.body.appendChild(stage);
    return mount(ViewerToolbar, {
      props: { ...getDefaultProps(), floating: true, ...extra },
      attachTo: stage,
      global: {
        mocks: { $t: (key: string) => key, $te: () => true },
        stubs: {
          BaseTooltip: {
            template:
              '<div class="tooltip-stub"><slot name="activator" :on="{}" /><slot /></div>',
          },
          SpinnerLoader: { template: "<div />" },
          unicon: { template: "<i />" },
        },
      },
    });
  };
  const hidden = (wrapper: ReturnType<typeof mountOn>) =>
    wrapper.find('[role="toolbar"]').classes().includes("opacity-0");
  const idle = async () => {
    vi.advanceTimersByTime(3000);
    await nextTick();
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("shows for 3 seconds, then fades out and lets clicks through", async () => {
    const wrapper = mountOn();
    expect(hidden(wrapper)).toBe(false);
    vi.advanceTimersByTime(2999);
    await nextTick();
    expect(hidden(wrapper)).toBe(false);
    await idle();
    const classes = wrapper.find('[role="toolbar"]').classes();
    expect(classes).toEqual(
      expect.arrayContaining(["opacity-0", "pointer-events-none"]),
    );
    expect(classes).toEqual(
      expect.arrayContaining([
        "transition-opacity",
        "duration-(--transition-duration-ui)",
        "motion-reduce:transition-none",
      ]),
    );
  });

  it.each(["pointermove", "pointerdown"])(
    "comes back on %s over the viewer, and hides 3 seconds after",
    async (type) => {
      const wrapper = mountOn();
      await idle();
      wrapper.element.parentElement!.dispatchEvent(new Event(type));
      await nextTick();
      expect(hidden(wrapper)).toBe(false);
      await idle();
      expect(hidden(wrapper)).toBe(true);
    },
  );

  it("stays while the pointer is on it", async () => {
    const wrapper = mountOn();
    const toolbar = wrapper.find('[role="toolbar"]');
    await toolbar.trigger("pointerenter");
    await idle();
    expect(hidden(wrapper)).toBe(false);
    await toolbar.trigger("pointerleave");
    await idle();
    expect(hidden(wrapper)).toBe(true);
  });

  it("stays while focus is inside it", async () => {
    const wrapper = mountOn();
    const toolbar = wrapper.find('[role="toolbar"]');
    await toolbar.trigger("focusin");
    await idle();
    expect(hidden(wrapper)).toBe(false);
    await toolbar.trigger("focusout");
    await idle();
    expect(hidden(wrapper)).toBe(true);
  });

  it("stays while the viewer asks for it", async () => {
    const wrapper = mountOn({ keepVisible: true });
    await idle();
    expect(hidden(wrapper)).toBe(false);
  });

  it("shows again when the file changes", async () => {
    const wrapper = mountOn();
    await idle();
    await wrapper.setProps({ mediafileId: "mediafile-2" });
    expect(hidden(wrapper)).toBe(false);
    await idle();
    expect(hidden(wrapper)).toBe(true);
  });

  it("never hides the full bar", async () => {
    const wrapper = mountOn({ floating: false });
    await idle();
    expect(hidden(wrapper)).toBe(false);
  });
});
