import { describe, expect, it } from "vitest";
import { gql } from "@apollo/client/core";
import { print } from "graphql";
import {
  entityPageDocuments,
  selectedOptionsByRelation,
  selectedOptionsDocument,
  withoutSelectedOptions,
} from "@/entityLayoutCache";

const entityQuery = (productionView: string, userView = "label") => gql`
  query getEntityById($id: String!, $type: String!) {
    Entity(id: $id, type: $type) {
      ...fullEntity
      intialValues {
        canUpdate
      }
    }
  }
  fragment fullEntity on Entity {
    id
    type
    ... on Production {
      ...fullProduction
    }
    ... on User {
      intialValues {
        email
      }
      entityView {
        ${userView}
      }
    }
  }
  fragment fullProduction on Production {
    intialValues {
      title
    }
    relationValues
    entityView {
      ${productionView}
    }
  }
  fragment inputfield on InputField {
    type
  }
`;

describe("relation labels in their own query", () => {
  const withSelectedOptions = gql`
    query getEntityById($id: String!, $type: String!) {
      Entity(id: $id, type: $type) {
        ... on Production {
          intialValues {
            title
          }
          entityView {
            label
            genres: metaData {
              label
              inputField(type: genreTypeField) {
                ...inputfield
              }
            }
          }
        }
      }
    }
    fragment inputfield on InputField {
      type
      relationType
      selectedOptions {
        id
        uuid
        type
      }
    }
  `;
  const optionsQuery = gql`
    query GetEntities($type: Entitytyping!) {
      Entities(type: $type) {
        results {
          ...minimalEntity
        }
        count
      }
    }
    fragment minimalEntity on Entity {
      id
      intialValues {
        title: keyValue(key: "siglum", source: metadata)
      }
    }
  `;

  it("gives the record page and the warm-up the same documents", () => {
    const page = entityPageDocuments(withSelectedOptions, optionsQuery);
    const warmUp = entityPageDocuments(withSelectedOptions, optionsQuery);
    expect(warmUp.entity).toBe(page.entity);
    expect(warmUp.labels).toBe(page.labels);
    expect(page.entity).toBe(withoutSelectedOptions(withSelectedOptions));
    expect(page.labels).toBe(
      selectedOptionsDocument(withSelectedOptions, optionsQuery),
    );
  });

  it("has no labels query for a schema without selected options", () => {
    const page = entityPageDocuments(entityQuery("label"), optionsQuery);
    expect(page.labels).toBeUndefined();
  });

  it("asks for each label with the same selection as the field's own options query", () => {
    const labels = print(
      selectedOptionsDocument(withSelectedOptions, optionsQuery),
    );
    expect(labels).toMatch(/selectedOptions \{\s*\.\.\. on Entity \{/);
    expect(labels).toContain(
      'title: keyValue(key: "siglum", source: metadata)',
    );
    expect(labels).not.toContain("fragment minimalEntity");
    expect(labels).not.toContain("count");
  });

  it("asks for an option only what its label is made of, so the options query's view config and nested fields stay out", () => {
    const withTeaser = gql`
      query GetEntities($type: Entitytyping!) {
        Entities(type: $type) {
          results {
            ...minimalToken
          }
        }
      }
      fragment minimalToken on Token {
        intialValues {
          ...auditValues
          name: keyValue(source: metadata)
        }
        teaserMetadata {
          status: metaData {
            inputField(type: tokenStatusTypeField) {
              ...inputfield
            }
          }
        }
        allowedViewModes {
          viewModes
        }
      }
      fragment auditValues on IntialValues {
        createdAt: keyValue(key: "date_created", source: root)
      }
    `;
    const labels = print(
      selectedOptionsDocument(withSelectedOptions, withTeaser),
    );
    expect(labels).toContain("... on Token");
    expect(labels).toContain("name: keyValue(source: metadata)");
    expect(labels).toContain(
      'createdAt: keyValue(key: "date_created", source: root)',
    );
    expect(labels).not.toContain("teaserMetadata");
    expect(labels).not.toContain("allowedViewModes");
    expect(labels).not.toContain("fragment minimalToken");
    expect(labels.match(/selectedOptions/g)).toHaveLength(1);
  });

  it("declares the variables the options selection uses", () => {
    const withUser = gql`
      query GetEntities($type: Entitytyping!, $userUuid: String) {
        Entities(type: $type) {
          results {
            ...ownedEntity
          }
        }
      }
      fragment ownedEntity on Entity {
        id
        intialValues {
          isMine: keyValue(key: "owner", userUuid: $userUuid)
        }
      }
    `;
    const labels = print(
      selectedOptionsDocument(withSelectedOptions, withUser),
    );
    expect(labels).toMatch(
      /query getEntityByIdSelectedOptions\(\$id: String!, \$type: String!, \$userUuid: String\)/,
    );
    expect(labels).not.toContain("$type: Entitytyping");
  });

  it("leaves them out of the entity query", () => {
    const entity = print(withoutSelectedOptions(withSelectedOptions));
    expect(entity).not.toContain("selectedOptions");
    expect(entity).toContain("relationType");
    expect(entity).toContain("intialValues");
  });

  it("asks the labels query only for the paths to them and their relation type", () => {
    const labels = print(selectedOptionsDocument(withSelectedOptions));
    expect(labels).toContain("genres: metaData");
    expect(labels).toContain("inputField(type: genreTypeField)");
    expect(labels).toContain("selectedOptions");
    expect(labels).toContain("relationType");
    expect(labels).toContain("query getEntityByIdSelectedOptions");
    expect(labels).not.toContain("intialValues");
    expect(labels).not.toMatch(/\blabel\b/);
    expect(labels).not.toMatch(/inputField\(type: genreTypeField\) \{\s*type/);
  });

  it("finds the labels of each relation type in the labels result", () => {
    const genres = [{ id: "GN-1" }];
    expect(
      selectedOptionsByRelation({
        entityView: {
          genres: {
            inputField: { relationType: "ref_genres", selectedOptions: genres },
          },
          title: { inputField: { relationType: null, selectedOptions: null } },
        },
      }),
    ).toEqual(new Map([["ref_genres", genres]]));
  });

  it("gives no labels for a relation type that two fields show differently", () => {
    expect(
      selectedOptionsByRelation({
        a: {
          inputField: { relationType: "ref_x", selectedOptions: [{ id: "1" }] },
        },
        b: {
          inputField: { relationType: "ref_x", selectedOptions: [{ id: "2" }] },
        },
      }).get("ref_x"),
    ).toBeNull();
  });
});
