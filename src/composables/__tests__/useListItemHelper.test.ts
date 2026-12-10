import { describe, it, expect } from "vitest";
import { useListItemHelper } from "@/composables/useListItemHelper";
import type { BaseEntity } from "@/generated-types/queries";

const entityWithThumbnail = (thumbnail: Record<string, unknown>) =>
  ({
    intialValues: { icon_filename: "abc-logo.jpg" },
    teaserMetadata: {
      icon: { __typename: "PanelThumbnail", key: "icon_filename", ...thumbnail },
    },
  }) as unknown as BaseEntity;

describe("useListItemHelper — media size", () => {
  const { mediaHasNativeSize } = useListItemHelper();

  it("shows media in its own size when the thumbnail asks for it", () => {
    expect(mediaHasNativeSize(entityWithThumbnail({ nativeSize: true }))).toBe(
      true,
    );
  });

  it.each([{ nativeSize: false }, { nativeSize: null }, {}])(
    "keeps the regular thumbnail otherwise (%o)",
    (thumbnail) => {
      expect(mediaHasNativeSize(entityWithThumbnail(thumbnail))).toBe(false);
    },
  );

  it("keeps the regular thumbnail without teaser metadata", () => {
    expect(mediaHasNativeSize({} as BaseEntity)).toBe(false);
  });
});
