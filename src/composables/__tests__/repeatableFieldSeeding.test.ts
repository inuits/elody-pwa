import { describe, expect, it } from "vitest";
import { defineComponent, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import { useField, useForm, type FormContext } from "vee-validate";
import { seedRepeatableFieldValue } from "@/composables/useRepeatableFields";

const ISBN_PATH = "intialValues.repeatable-panels.isbn_group[0].isbn";

const mountSeededForm = () => {
  let form: FormContext<any> | undefined;
  const Field = defineComponent({
    setup() {
      const field = useField(ISBN_PATH);
      seedRepeatableFieldValue(field, "90-6213-281-2");
      return () => null;
    },
  });
  mount(
    defineComponent({
      components: { Field },
      setup() {
        form = useForm({
          initialValues: {
            intialValues: { isbn_group: [{ isbn: "90-6213-281-2" }] },
          },
        });
        return {};
      },
      template: "<Field />",
    }),
  );
  return form!;
};

const isbnOf = (values: any) =>
  values.intialValues["repeatable-panels"]?.isbn_group?.[0]?.isbn;

describe("seedRepeatableFieldValue", () => {
  it("keeps the seeded value after the edit is discarded", async () => {
    const form = mountSeededForm();

    form.resetForm(
      { values: JSON.parse(JSON.stringify(form.meta.value.initialValues)) },
      { force: true },
    );
    await nextTick();

    expect(isbnOf(form.values)).toBe("90-6213-281-2");
  });

  it("keeps the seeded value after a reset with refetched entity values", async () => {
    const form = mountSeededForm();

    form.resetForm({
      values: { intialValues: { isbn_group: [{ isbn: "90-6213-281-2" }] } },
    });
    await nextTick();

    expect(isbnOf(form.values)).toBe("90-6213-281-2");
  });

  it("does not mark the seeded field as dirty", () => {
    const form = mountSeededForm();

    expect(form.meta.value.dirty).toBe(false);
  });
});
