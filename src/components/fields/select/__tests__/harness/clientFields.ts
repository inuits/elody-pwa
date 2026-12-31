const searchByTitle = (entityType: string) => ({
  type: "text",
  key: ["elody:1|properties.title.value"],
  value: "*",
  match_exact: false,
  item_types: [entityType],
});

export const fields = {
  plainRelationMulti: {
    type: "dropdownMultiselectRelations",
    entityType: "language",
    relationType: "hasLanguage",
    fromRelationType: "isLanguageFor",
    advancedFilterInputForSearchingOptions: searchByTitle("language"),
  },

  vlizCoordinateReferenceSystem: {
    type: "dropdownMultiselectRelations",
    relationType: "hasCoordinateReferenceSystem",
    fromRelationType: "isCoordinateReferenceSystemFor",
    advancedFilterInputForSearchingOptions: {
      type: "text",
      key: ["vliz:1|properties.title.value"],
      value: "*",
      match_exact: false,
      item_types: ["coordinateReferenceSystem"],
    },
    advancedFilterInputForRetrievingRelatedOptions: [
      { type: "type", value: "coordinateReferenceSystem", match_exact: true },
      {
        type: "id",
        key: ["vliz:1|identifiers"],
        value: "$hasCoordinateReferenceSystem",
        match_exact: true,
        returnIdAtIndex: -1,
      },
    ],
  },

  pzaDeviceProfile: {
    type: "dropdownSingleselectRelations",
    relationType: "hasDeviceProfile",
    fromRelationType: "isIotDeviceProfileFor",
    dependsOn: "hasDeviceModel",
    advancedFilterInputForSearchingOptions: searchByTitle("IotDeviceProfile"),
    advancedFilterInputForRetrievingOptions: [
      {
        type: "text",
        key: ["iot:1|properties.name.value"],
        value: "*",
        match_exact: false,
      },
      {
        type: "text",
        key: ["iot:1|properties.ref_device_model.value"],
        value: "$hasDeviceModel",
        match_exact: true,
      },
      { type: "type", value: "IotDeviceProfile" },
    ],
    relationFilter: {
      type: "selection",
      key: ["iot:1|identifiers"],
      value: "$relationValues.hasDeviceProfile.key",
      match_exact: true,
      item_types: [],
    },
  },

  podiumnetNotificationVenues: {
    type: "dropdownMultiselectRelations",
    relationType: "ref_organization",
    fromRelationType: "isOrganizationFor",
    isMetadataField: false,
    resolveOptionsFilterOnModalParent: true,
    advancedFilterInputForRetrievingOptions: [
      { type: "type", value: "organization" },
      {
        type: "text",
        key: ["podiumnet:1|properties.name.value"],
        value: "*",
        match_exact: false,
      },
      {
        type: "selection",
        key: ["podiumnet:1|id"],
        value: "$ref_venues",
        returnIdAtIndex: -1,
        match_exact: true,
      },
    ],
    advancedFilterInputForSearchingOptions: {
      type: "text",
      key: ["podiumnet:1|properties.name.value"],
      value: "*",
      match_exact: false,
      item_types: ["organization"],
    },
  },

  podiumnetBookingAgency: {
    type: "dropdownSingleselectRelations",
    entityType: "organization",
    relationType: "ref_booking_agency",
    fromRelationType: "isOrganizationFor",
    optionsOrderByKey: "properties.name.value",
    autoSelectable: true,
    advancedFilterInputForSearchingOptions: searchByTitle("organization"),
    advancedFilterInputForRetrievingOptions: [
      {
        type: "text",
        key: ["podiumnet:1|properties.name.value"],
        value: "*",
        match_exact: false,
      },
      {
        type: "selection",
        key: "type",
        value: ["organization"],
        match_exact: true,
      },
      {
        type: "boolean",
        key: "properties.is_booker.value",
        value: [true],
        match_exact: true,
      },
      {
        lookup: {
          from: "users_actual",
          local_field: "id",
          foreign_field: "properties.ref_organizations.value",
          as: "lookup.virtual_relations.ref_users",
        },
        type: "text",
        key: "lookup.virtual_relations.ref_users.identifiers",
        match_exact: true,
        value: "user@example.org",
      },
    ],
    relationFilter: {
      type: "selection",
      key: ["podiumnet:1|identifiers"],
      value: "$relationValues.ref_booking_agency.key",
      match_exact: true,
      item_types: ["organization"],
    },
  },

  ugentBibliographicalReferences: {
    type: "dropdownMultiselectRelations",
    relationType: "ref_bibliographical_references",
    fromRelationType: "isBibliographicalReferenceFor",
    metadataOnRelationFieldConfig: { enabled: true, key: "page_number" },
    advancedFilterInputForSearchingOptions: searchByTitle(
      "bibliographicalReference",
    ),
    relationFilter: {
      type: "selection",
      key: ["aicap:1|id"],
      value: "$relationValues.ref_bibliographical_references.key",
      match_exact: true,
      item_types: [],
    },
    advancedFilterInputForRetrievingOptions: [
      {
        type: "text",
        key: ["aicap:1|properties.author_and_year.value"],
        value: "*",
        match_exact: false,
      },
      { type: "type", value: "bibliographicalReference" },
    ],
  },

  vlaccAuthorName: {
    type: "dropdownSingleselectRelations",
    entityType: "person",
    relationType: "ref_authors",
    fromRelationType: "isPersonFor",
    isMetadataField: false,
    optionLabelKeys: ["name", "life_dates", "roman_numeral"],
    canCreateEntityFromOption: true,
    deferEntityCreation: true,
    metadataKeyToCreateEntityFromOption: "name",
    advancedFilterInputForSearchingOptions: searchByTitle("person"),
    advancedFilterInputForRetrievingOptions: [
      {
        type: "text",
        key: ["vlacc:1|properties.name.value"],
        value: "*",
        match_exact: false,
      },
      {
        type: "selection",
        key: "type",
        value: ["person", "corporation"],
        match_exact: true,
      },
    ],
  },

  vlaccCreatableRelation: {
    type: "dropdownMultiselectRelations",
    entityType: "genre",
    relationType: "ref_genres",
    fromRelationType: "isGenreFor",
    canCreateEntityFromOption: true,
    metadataKeyToCreateEntityFromOption: "name",
    metadataToCreateEntityFromOption: [{ key: "status", value: "unverified" }],
    advancedFilterInputForSearchingOptions: searchByTitle("genre"),
  },

  relationStoredAsMetadata: {
    type: "dropdownSingleselectRelations",
    entityType: "language",
    relationType: "hasLanguage",
    fromRelationType: "isLanguageFor",
    isMetadataField: true,
    advancedFilterInputForSearchingOptions: searchByTitle("language"),
    advancedFilterInputForRetrievingOptions: [
      { type: "type", value: "language" },
    ],
  },

  vlaccCode: {
    type: "dropdownMultiselectMetadata",
    multiple: true,
    isMetadataField: true,
    canCreateEntityFromOption: true,
  },

  vlaccCantookStatus: {
    type: "dropdownSingleselectMetadata",
    autoSelectable: true,
    options: [
      {
        icon: "NoIcon",
        label: "metadata.labels.unverified",
        value: "unverified",
      },
    ],
  },

  metadataSingle: {
    type: "dropdownSingleselectMetadata",
    options: [
      { icon: "NoIcon", label: "Admin", value: "venue_admin" },
      { icon: "NoIcon", label: "Member", value: "venue_member" },
    ],
  },
  metadataMulti: {
    type: "dropdownMultiselectMetadata",
    options: [
      { icon: "NoIcon", label: "Red", value: "red" },
      { icon: "NoIcon", label: "Green", value: "green" },
      { icon: "NoIcon", label: "Light green", value: "light_green" },
    ],
  },
};
