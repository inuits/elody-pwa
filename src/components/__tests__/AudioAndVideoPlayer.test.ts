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
  props: ["mode", "mediafileId", "originalFilename", "floating", "playbackRate"],
  emits: ["update:playbackRate"],
  template: "<div />",
};

const source = {
  id: "mediafile-1",
  intialValues: { original_filename: "clip.mp4" },
};

const getWrapper = (mediaType: "Audio" | "Video" = "Video") =>
  mount(AudioAndVideoPlayer, {
    props: { source, mediaType },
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

  it("has no download button of its own", () => {
    expect(getWrapper().findAll("button")).toHaveLength(0);
  });

  it("keeps the native media controls", () => {
    expect(getWrapper("Video").find("video").attributes()).toHaveProperty(
      "controls",
    );
    expect(getWrapper("Audio").find("audio").attributes()).toHaveProperty(
      "controls",
    );
  });
});
