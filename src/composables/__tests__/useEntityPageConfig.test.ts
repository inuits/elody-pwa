import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import type {
  ContextMenuActionRouteConfig,
  EntityPageConfig,
} from "@/types/contextMenuRouteConfig";

const mockRoute = ref({
  meta: {} as Record<string, unknown>,
  params: { type: "productions" } as Record<string, unknown>,
});

const mockRegisteredRoutes = ref<Array<Record<string, unknown>>>([]);

vi.mock("vue-router", () => ({
  useRoute: () => mockRoute.value,
  useRouter: () => ({ getRoutes: () => mockRegisteredRoutes.value }),
}));

vi.mock("@/helpers", () => ({
  mapUrlToEntityType: (slug: string) => {
    const map: Record<string, string> = {
      productions: "production",
      venues: "venue",
      "asset-parts": "AssetPart",
    };
    return map[slug];
  },
}));

const downloadZipAction: ContextMenuActionRouteConfig = {
  type: "downloadZip",
  label: "contextMenu.downloadZip",
  icon: "Download",
  endpointUrl: "api/download/zip/$id",
  endpointMethod: "GET",
};

const elodyAction: ContextMenuActionRouteConfig = {
  type: "elody",
  action: "CreateEntityFromExternalSource" as any,
  label: "contextMenu.create",
  icon: "Create",
};

describe("useEntityPageConfig", () => {
  beforeEach(() => {
    mockRoute.value = {
      meta: {},
      params: { type: "productions" },
    };
    mockRegisteredRoutes.value = [];
  });

  it.each([
    [{ production: { deleteLinkedMediafilesByDefault: true } }, true],
    [{ venue: { deleteLinkedMediafilesByDefault: true } }, false],
    [undefined, false],
  ])(
    "deletes linked mediafiles by default only for the type that sets it (%o)",
    (entityPageConfig, expected) => {
      mockRoute.value.meta = { entityPageConfig };
      const { deleteLinkedMediafilesByDefault } = useEntityPageConfig();
      expect(deleteLinkedMediafilesByDefault.value).toBe(expected);
    },
  );

  describe("actions", () => {
    it("returns empty array when no entityPageConfig on route", () => {
      mockRoute.value.meta = {};

      const { actions } = useEntityPageConfig();

      expect(actions.value).toEqual([]);
    });

    it("returns actions for the current entity type", () => {
      const config: EntityPageConfig = {
        production: { actions: [downloadZipAction] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { actions } = useEntityPageConfig();

      expect(actions.value).toEqual([downloadZipAction]);
    });

    it("returns empty array when entity type is not in config", () => {
      const config: EntityPageConfig = {
        venue: { actions: [elodyAction] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { actions } = useEntityPageConfig();

      expect(actions.value).toEqual([]);
    });

    it("falls back to raw slug when mapUrlToEntityType returns undefined", () => {
      const config: EntityPageConfig = {
        boekenbank: { actions: [elodyAction] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "boekenbank" } };

      const { actions } = useEntityPageConfig();

      expect(actions.value).toEqual([elodyAction]);
    });

    it("returns empty array when route params have no type", () => {
      const config: EntityPageConfig = {
        production: { actions: [downloadZipAction] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: {} };

      const { actions } = useEntityPageConfig();

      expect(actions.value).toEqual([]);
    });
  });

  describe("hasEditMetadataButton", () => {
    it("returns undefined when no config", () => {
      const { hasEditMetadataButton } = useEntityPageConfig();
      expect(hasEditMetadataButton.value).toBeUndefined();
    });

    it("returns false when configured as false", () => {
      const config: EntityPageConfig = {
        production: { hasEditMetadataButton: false },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { hasEditMetadataButton } = useEntityPageConfig();

      expect(hasEditMetadataButton.value).toBe(false);
    });

    it("resolves the entity type from the overview route's slug, not from the __typename", () => {
      mockRegisteredRoutes.value = [
        { path: "/asset-parts", meta: { slug: "asset-parts", entityType: "asset_part" } },
      ];
      const config: EntityPageConfig = {
        asset_part: { hasEditMetadataButton: false },
      };
      mockRoute.value = {
        meta: { entityPageConfig: config },
        params: { type: "asset-parts" },
      };

      const { hasEditMetadataButton } = useEntityPageConfig();

      expect(hasEditMetadataButton.value).toBe(false);
    });

    it("resolves an overview route whose path is prefixed with a param", () => {
      mockRegisteredRoutes.value = [
        { path: "/:tenant?/alerts", meta: { entityType: "iot_alert" } },
      ];
      const config: EntityPageConfig = {
        iot_alert: { hasEditMetadataButton: false },
      };
      mockRoute.value = {
        meta: { entityPageConfig: config },
        params: { type: "alerts" },
      };

      const { hasEditMetadataButton } = useEntityPageConfig();

      expect(hasEditMetadataButton.value).toBe(false);
    });

    it("resolves a slug that has no resemblance to the entity type", () => {
      mockRegisteredRoutes.value = [
        { path: "/gizmos", meta: { entityType: "whatsit_type" } },
      ];
      const config: EntityPageConfig = {
        whatsit_type: { hasEditMetadataButton: false },
      };
      mockRoute.value = {
        meta: { entityPageConfig: config },
        params: { type: "gizmos" },
      };

      const { hasEditMetadataButton } = useEntityPageConfig();

      expect(hasEditMetadataButton.value).toBe(false);
    });

    it("returns true when configured as true", () => {
      const config: EntityPageConfig = {
        production: { hasEditMetadataButton: true },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { hasEditMetadataButton } = useEntityPageConfig();

      expect(hasEditMetadataButton.value).toBe(true);
    });
  });

  describe("jobStatusPolling", () => {
    it("returns false when not configured", () => {
      const config: EntityPageConfig = {
        production: { actions: [] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { jobStatusPolling } = useEntityPageConfig();

      expect(jobStatusPolling.value).toBe(false);
    });

    it("returns true when configured as true", () => {
      const config: EntityPageConfig = {
        production: { jobStatusPolling: true },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { jobStatusPolling } = useEntityPageConfig();

      expect(jobStatusPolling.value).toBe(true);
    });
  });

  describe("deleteButton", () => {
    it("returns undefined when not configured", () => {
      const config: EntityPageConfig = {
        production: { actions: [] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { deleteButton } = useEntityPageConfig();

      expect(deleteButton.value).toBeUndefined();
    });

    it("returns false when delete button is disabled", () => {
      const config: EntityPageConfig = {
        production: { deleteButton: false },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { deleteButton } = useEntityPageConfig();

      expect(deleteButton.value).toBe(false);
    });

    it("returns config when custom button is configured", () => {
      const archiveConfig = { label: "header.archive", mutation: "ArchiveProduction" };
      const config: EntityPageConfig = {
        production: { deleteButton: archiveConfig },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { deleteButton } = useEntityPageConfig();

      expect(deleteButton.value).toEqual(archiveConfig);
    });

    it("returns toggle config when a toggle button is configured", () => {
      const toggleConfig = {
        toggle: true as const,
        metadataKey: "intialValues.enabled",
        whenTrue: { label: "header.disable-user", mutation: "DisableUser" },
        whenFalse: { label: "header.enable-user", mutation: "EnableUser" },
      };
      const config: EntityPageConfig = {
        production: { deleteButton: toggleConfig },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { deleteButton } = useEntityPageConfig();

      expect(deleteButton.value).toEqual(toggleConfig);
    });
  });

  describe("showNavigationArrows", () => {
    it("defaults to true when there is no entityPageConfig on the route", () => {
      mockRoute.value = { meta: {}, params: { type: "productions" } };

      const { showNavigationArrows } = useEntityPageConfig();

      expect(showNavigationArrows.value).toBe(true);
    });

    it("defaults to true when not explicitly configured for the entity type", () => {
      const config: EntityPageConfig = {
        production: { actions: [] },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { showNavigationArrows } = useEntityPageConfig();

      expect(showNavigationArrows.value).toBe(true);
    });

    it("returns false when explicitly disabled for the entity type", () => {
      const config: EntityPageConfig = {
        production: { showNavigationArrows: false },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { showNavigationArrows } = useEntityPageConfig();

      expect(showNavigationArrows.value).toBe(false);
    });

    it("returns true when explicitly enabled for the entity type", () => {
      const config: EntityPageConfig = {
        production: { showNavigationArrows: true },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { showNavigationArrows } = useEntityPageConfig();

      expect(showNavigationArrows.value).toBe(true);
    });
  });

  describe("seenTracking", () => {
    it("is undefined when seen tracking is off", () => {
      const config: EntityPageConfig = { production: {} };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { seenTracking } = useEntityPageConfig();

      expect(seenTracking.value).toBeUndefined();
    });

    it("dims seen items by default", () => {
      const config: EntityPageConfig = { production: { trackSeen: true } };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { seenTracking } = useEntityPageConfig();

      expect(seenTracking.value).toEqual({
        activityKey: undefined,
        display: "dimSeen",
        ttlDays: undefined,
      });
    });

    it("returns the configured activity key, display and ttl", () => {
      const config: EntityPageConfig = {
        production: {
          trackSeen: true,
          seenActivityKey: "last_activity_at",
          seenDisplay: "highlightNew",
          seenTtlDays: 30,
        },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { seenTracking } = useEntityPageConfig();

      expect(seenTracking.value).toEqual({
        activityKey: "last_activity_at",
        display: "highlightNew",
        ttlDays: 30,
      });
    });
  });

  describe("seenTrackingForType", () => {
    it("returns the seen tracking of another entity type than the route's", () => {
      const config: EntityPageConfig = {
        production: {},
        comment: {
          trackSeen: true,
          seenActivityKey: "last_activity_at",
          seenDisplay: "highlightNew",
          seenTtlDays: 30,
        },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { seenTrackingForType } = useEntityPageConfig();

      expect(seenTrackingForType("comment")).toEqual({
        activityKey: "last_activity_at",
        display: "highlightNew",
        ttlDays: 30,
      });
      expect(seenTrackingForType("production")).toBeUndefined();
      expect(seenTrackingForType("venue")).toBeUndefined();
    });

    it("is undefined without an entityPageConfig on the route", () => {
      const { seenTrackingForType } = useEntityPageConfig();

      expect(seenTrackingForType("comment")).toBeUndefined();
    });
  });
});

describe("hasEditMetadataButtonForType", () => {
  // A view of several entities (the WEM overview) asks per entity type.
  it("is on only for an entity type whose config turns it on", () => {
    mockRoute.value = {
      meta: {
        entityPageConfig: {
          work: { hasEditMetadataButton: true },
          expression: { hasEditMetadataButton: false },
          manifestation: {},
        } as EntityPageConfig,
      },
      params: { type: "works" },
    };

    const { hasEditMetadataButtonForType } = useEntityPageConfig();

    expect(hasEditMetadataButtonForType("work")).toBe(true);
    expect(hasEditMetadataButtonForType("Work")).toBe(true);
    expect(hasEditMetadataButtonForType("expression")).toBe(false);
    expect(hasEditMetadataButtonForType("manifestation")).toBe(false);
    expect(hasEditMetadataButtonForType("person")).toBe(false);
  });

  it("is off without an entityPageConfig on the route", () => {
    mockRoute.value = { meta: {}, params: {} };
    const { hasEditMetadataButtonForType } = useEntityPageConfig();
    expect(hasEditMetadataButtonForType("work")).toBe(false);
  });
});

describe("slug casing", () => {
  beforeEach(() => {
    mockRegisteredRoutes.value = [];
  });

  // The url carries the entity type as the app spells it ("MediaFile"), while
  // the config is keyed by the type as the backend stores it ("mediafile").
  it("finds the config of a slug that differs from its key only in casing", () => {
    mockRoute.value = {
      meta: {
        entityPageConfig: {
          mediafile: { hasEditMetadataButton: false },
        } as EntityPageConfig,
      },
      params: { type: "MediaFile" },
    };

    const { hasEditMetadataButton } = useEntityPageConfig();

    expect(hasEditMetadataButton.value).toBe(false);
  });

  describe("showHistoryButton", () => {
    it("returns false when no config", () => {
      const { showHistoryButton } = useEntityPageConfig();
      expect(showHistoryButton.value).toBe(false);
    });

    it("returns false when configured as false", () => {
      const config: EntityPageConfig = {
        production: { showHistoryButton: false },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { showHistoryButton } = useEntityPageConfig();

      expect(showHistoryButton.value).toBe(false);
    });

    it("returns true when configured as true", () => {
      const config: EntityPageConfig = {
        production: { showHistoryButton: true },
      };
      mockRoute.value = { meta: { entityPageConfig: config }, params: { type: "productions" } };

      const { showHistoryButton } = useEntityPageConfig();

      expect(showHistoryButton.value).toBe(true);
    });
  });
});
