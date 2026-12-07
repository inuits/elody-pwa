import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import AudioAndVideoPlayer from "@/components/base/AudioAndVideoPlayer.vue";

vi.mock("@/composables/useEntityMediafileSelector", () => ({
  useEntityMediafileSelector: () => ({
    getValueOfMediafile: () => "video/mp4",
  }),
}));

const ViewerToolbarStub = {
  name: "ViewerToolbar",
  props: [
    "mode",
    "mediafileId",
    "originalFilename",
    "floating",
    "playbackRate",
    "playing",
    "muted",
    "currentTime",
    "duration",
    "canFullscreen",
    "keepVisible",
  ],
  emits: [
    "update:playbackRate",
    "toggle-play",
    "toggle-mute",
    "seek",
    "fullscreen",
  ],
  template: "<div />",
};

const source = {
  id: "mediafile-1",
  intialValues: { original_filename: "clip.mp4" },
};

const getWrapper = (
  mediaType: "Audio" | "Video" = "Video",
  hideFilename = false,
) =>
  mount(AudioAndVideoPlayer, {
    props: { source, mediaType, hideFilename },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { ViewerToolbar: ViewerToolbarStub, unicon: true },
    },
  });

describe("AudioAndVideoPlayer - toolbar", () => {
  it("uses the shared viewer toolbar in av mode for this file", () => {
    const toolbar = getWrapper().findComponent(ViewerToolbarStub);
    expect(toolbar.props("mode")).toBe("av");
    expect(toolbar.props("mediafileId")).toBe("mediafile-1");
    expect(toolbar.props("originalFilename")).toBe("clip.mp4");
  });

  it("floats the toolbar like the other viewers", () => {
    expect(
      getWrapper().findComponent(ViewerToolbarStub).props("floating"),
    ).toBe(true);
  });

  it.each(["Video", "Audio"] as const)(
    "plays the %s at the speed picked in the toolbar",
    async (mediaType) => {
      const wrapper = getWrapper(mediaType);
      const toolbar = wrapper.findComponent(ViewerToolbarStub);
      expect(toolbar.props("playbackRate")).toBe(1);

      toolbar.vm.$emit("update:playbackRate", 1.5);
      await nextTick();

      const media = wrapper.find(mediaType === "Video" ? "video" : "audio")
        .element as HTMLMediaElement;
      expect(media.playbackRate).toBe(1.5);
      expect(toolbar.props("playbackRate")).toBe(1.5);
    },
  );

  it("shows an audio file as a centred player with its name", () => {
    const wrapper = getWrapper("Audio");
    const card = wrapper.find('[data-testid="audio-player"]');
    expect(card.text()).toContain("clip.mp4");
    expect(card.find("audio").exists()).toBe(true);
  });

  it("leaves the name out when something else already shows it", () => {
    const card = getWrapper("Audio", true).find('[data-testid="audio-player"]');
    expect(card.text()).not.toContain("clip.mp4");
    expect(card.find("audio").exists()).toBe(true);
  });

  it("has no download button of its own", () => {
    expect(getWrapper().findAll("button")).toHaveLength(0);
  });

  it.each(["Video", "Audio"] as const)(
    "drops the native controls of the %s for the toolbar",
    (mediaType) => {
      const media = getWrapper(mediaType).find(
        mediaType === "Video" ? "video" : "audio",
      );
      expect(media.attributes()).not.toHaveProperty("controls");
    },
  );

  it("offers fullscreen for a video only", () => {
    expect(
      getWrapper("Video")
        .findComponent(ViewerToolbarStub)
        .props("canFullscreen"),
    ).toBe(true);
    expect(
      getWrapper("Audio")
        .findComponent(ViewerToolbarStub)
        .props("canFullscreen"),
    ).toBe(false);
  });
});

describe("AudioAndVideoPlayer - transport", () => {
  const setup = (mediaType: "Audio" | "Video" = "Video") => {
    const wrapper = getWrapper(mediaType);
    const media = wrapper.find(mediaType === "Video" ? "video" : "audio")
      .element as HTMLMediaElement;
    const toolbar = () => wrapper.findComponent(ViewerToolbarStub);
    return { wrapper, media, toolbar };
  };

  it("plays and pauses from the toolbar and reflects the state", async () => {
    const { media, toolbar } = setup();
    let paused = true;
    Object.defineProperty(media, "paused", { get: () => paused });
    media.play = vi.fn(async () => {
      paused = false;
      media.dispatchEvent(new Event("play"));
    });
    media.pause = vi.fn(() => {
      paused = true;
      media.dispatchEvent(new Event("pause"));
    });

    toolbar().vm.$emit("toggle-play");
    await nextTick();
    expect(media.play).toHaveBeenCalled();
    expect(toolbar().props("playing")).toBe(true);

    toolbar().vm.$emit("toggle-play");
    await nextTick();
    expect(media.pause).toHaveBeenCalled();
    expect(toolbar().props("playing")).toBe(false);
  });

  it.each(["Video", "Audio"] as const)(
    "keeps the toolbar up while the %s is paused",
    async (mediaType) => {
      const { media, toolbar } = setup(mediaType);
      expect(toolbar().props("keepVisible")).toBe(true);
      media.dispatchEvent(new Event("play"));
      await nextTick();
      expect(toolbar().props("keepVisible")).toBe(false);
    },
  );

  it("toggles play when the video itself is clicked", async () => {
    const { wrapper, media } = setup();
    media.play = vi.fn(async () => {});
    await wrapper.find("video").trigger("click");
    expect(media.play).toHaveBeenCalled();
  });

  it("passes the time and duration, and seeks", async () => {
    const { media, toolbar } = setup("Audio");
    Object.defineProperty(media, "duration", { value: 57 });
    media.dispatchEvent(new Event("loadedmetadata"));
    media.currentTime = 12;
    media.dispatchEvent(new Event("timeupdate"));
    await nextTick();
    expect(toolbar().props("duration")).toBe(57);
    expect(toolbar().props("currentTime")).toBe(12);

    toolbar().vm.$emit("seek", 30);
    await nextTick();
    expect(media.currentTime).toBe(30);
  });

  it("mutes and unmutes", async () => {
    const { media, toolbar } = setup();
    toolbar().vm.$emit("toggle-mute");
    media.dispatchEvent(new Event("volumechange"));
    await nextTick();
    expect(media.muted).toBe(true);
    expect(toolbar().props("muted")).toBe(true);
  });

  it("puts the video in fullscreen", async () => {
    const { wrapper, toolbar } = setup();
    const stage = wrapper.find('[data-testid="video-stage"]')
      .element as HTMLElement;
    stage.requestFullscreen = vi.fn(async () => {});
    toolbar().vm.$emit("fullscreen");
    expect(stage.requestFullscreen).toHaveBeenCalled();
  });
});
