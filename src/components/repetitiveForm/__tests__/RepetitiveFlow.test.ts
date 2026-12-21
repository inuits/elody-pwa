import { describe, it, expect, vi, beforeEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import {
  Entitytyping,
  RepetitiveRelationTrigger,
} from "@/generated-types/queries";
import { useRepetitiveForm } from "@/composables/useRepetitiveForm";
import useEntitySingle from "@/composables/useEntitySingle";
import useEntityPickerModal from "@/composables/useEntityPickerModal";
import {
  BulkOperationsContextEnum,
  useBulkOperations,
} from "@/composables/useBulkOperations";
import { useModalActions } from "@/composables/useModalActions";
import RepetitiveFlow from "@/components/repetitiveForm/RepetitiveFlow.vue";

const routeMocks = vi.hoisted(() => ({ id: "org-1" as string | undefined }));
vi.mock("vue-router", () => ({
  useRouter: () => ({}),
  useRoute: () => ({ params: { id: routeMocks.id } }),
}));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}|${params.current}/${params.total}|${params.label}` : key,
  }),
}));
const manageMocks = vi.hoisted(() => ({
  createEntity: vi.fn(),
  addRelations: vi.fn().mockResolvedValue(undefined),
  deleteEntity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/composables/useManageEntities", () => ({
  useManageEntities: () => ({
    createEntity: manageMocks.createEntity,
    addRelations: manageMocks.addRelations,
    deleteEntity: manageMocks.deleteEntity,
  }),
}));
// deliberately NOT mocked: it is module-scoped state shared with the page the
// flow opens on top of, and the tests below assert the flow leaves it clean
const confirmMocks = vi.hoisted(() => ({
  confirm: vi.fn(),
}));
vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({
    confirm: confirmMocks.confirm,
  }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({}),
}));
const notificationMocks = vi.hoisted(() => ({
  displayErrorNotification: vi.fn(),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displayErrorNotification: notificationMocks.displayErrorNotification,
  }),
}));
const errorCodeMocks = vi.hoisted(() => ({
  getMessageAndCodeFromErrorString: vi.fn(async (error: string) => ({
    code: undefined,
    message: error,
  })),
}));
vi.mock("@/composables/useErrorCodes", () => ({
  useErrorCodes: () => ({
    getMessageAndCodeFromErrorString:
      errorCodeMocks.getMessageAndCodeFromErrorString,
  }),
}));
vi.mock("@/components/repetitiveForm/RepetitiveStepModal.vue", () => ({
  default: {
    name: "RepetitiveStepModal",
    props: ["open", "title"],
    emits: ["close"],
    template:
      "<div><div data-testid='header-extra'><slot name='headerExtra' /></div><slot /></div>",
  },
}));
vi.mock("@/components/repetitiveForm/RepetitiveStepField.vue", () => ({
  default: {
    name: "RepetitiveStepField",
    props: [
      "step",
      "scopeFilter",
      "skipSearch",
      "createPrefill",
      "pickerParentUuid",
    ],
    emits: ["selected", "created", "metadataSubmitted", "terminalSelected"],
    template: "<div data-testid='step-field'><slot name='actions' /></div>",
  },
}));
vi.mock("@/components/repetitiveForm/RepetitiveOverview.vue", () => ({
  default: {
    name: "RepetitiveOverview",
    props: ["branches", "steps", "repeatable", "undoable"],
    emits: ["remove", "undo"],
    template: "<div data-testid='overview-stub' />",
  },
}));
vi.mock("@/components/dynamicForms/DynamicForm.vue", () => ({
  default: {
    name: "DynamicForm",
    props: [
      "dynamicFormQuery",
      "router",
      "prefilledFormValues",
      "emitEntityCreated",
    ],
    emits: ["entityCreated"],
    template: "<div data-testid='dynamic-form-stub' />",
  },
}));

const omnibusConfig = () => ({
  label: "repetitiveForm.omnibus-title",
  repeatable: true,
  steps: [
    {
      key: "work",
      label: "repetitiveForm.step-work",
      entityType: Entitytyping.Work,
      createForm: "GetWorkCreationForm",
    },
    {
      key: "expression",
      entityType: Entitytyping.Expression,
      createForm: "GetExpressionCreationForm",
      scopeToRelationOf: { step: "work", relationType: "refWork" },
      skipSearchIfPriorIsNew: true,
      relations: [
        {
          to: "work",
          relationType: "refWork",
          createWhen: RepetitiveRelationTrigger.OnCreate,
        },
      ],
    },
  ],
  finalize: {
    label: "repetitiveForm.finalize-omnibus",
    entityType: Entitytyping.Manifestation,
    createForm: "GetManifestationCreationForm",
    relations: [
      {
        toAllOf: "expression",
        relationType: "refExpressions",
        createWhen: RepetitiveRelationTrigger.OnFinalize,
      },
    ],
  },
});

const getWrapper = () =>
  shallowMount(RepetitiveFlow, {
    props: { open: true, config: omnibusConfig() },
    global: {
      mocks: { $t: (k: string) => k },
      renderStubDefaultSlot: true,
      // render the mocked step field for real so its named `actions` slot
      // (which now hosts the flow's back button) is part of the DOM
      stubs: { RepetitiveStepField: false, RepetitiveStepModal: false },
    },
  });

const field = (w: ReturnType<typeof getWrapper>) =>
  w.findComponent({ name: "RepetitiveStepField" });
const overview = (w: ReturnType<typeof getWrapper>) =>
  w.findComponent({ name: "RepetitiveOverview" });
const form = (w: ReturnType<typeof getWrapper>) =>
  w.findComponent({ name: "DynamicForm" });
const modal = (w: ReturnType<typeof getWrapper>) =>
  w.findComponent({ name: "RepetitiveStepModal" });

// guided-flow.md: the flow opens on step 1 and starts the next chain itself
const startBranch = async (w: ReturnType<typeof getWrapper>) => {
  await w.vm.$nextTick();
};

const finish = async (w: ReturnType<typeof getWrapper>) => {
  await w.find("[data-testid='repetitive-flow-save-close']").trigger("click");
  await flushPromises();
};

const completeOneBranch = async (w: ReturnType<typeof getWrapper>) => {
  await startBranch(w);
  field(w).vm.$emit("selected", [{ id: "work-1" }]);
  await flushPromises();
  field(w).vm.$emit("selected", [{ id: "expr-1" }]);
  await flushPromises();
};

describe("RepetitiveFlow", () => {
  beforeEach(() => {
    useRepetitiveForm().resetFlow();
    confirmMocks.confirm.mockReset();
  });

  it("initialises the flow and opens on the first step beside an empty rail", () => {
    const wrapper = getWrapper();
    expect(useRepetitiveForm().flowConfig.value).not.toBeNull();
    expect(field(wrapper).props("step").key).toBe("work");
    expect(overview(wrapper).exists()).toBe(true);
    expect(overview(wrapper).props("branches")).toHaveLength(0);
  });

  // G6 (option B): a picker step drops the card (and its tint); forms keep it
  it("drops the step card look while the step shows a picker", () => {
    const card = getWrapper().find("[data-testid='repetitive-flow-step-card']");
    expect(card.classes()).toEqual(
      expect.arrayContaining([
        "bg-surface-group-form",
        "has-[[data-testid=repetitive-step-picker]]:bg-transparent",
        "has-[[data-testid=repetitive-step-picker]]:p-0",
      ]),
    );
  });

  it("titles the modal with the configured flow label", () => {
    const wrapper = getWrapper();
    expect(modal(wrapper).props("title")).toBe("repetitiveForm.omnibus-title");
  });

  it("shows the first step field on open", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    expect(field(wrapper).exists()).toBe(true);
    expect(field(wrapper).props("step").key).toBe("work");
    expect(field(wrapper).props("scopeFilter")).toBeNull();
  });

  it("has no back button on the first step of a fresh chain", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    expect(wrapper.find("[data-testid='repetitive-flow-back']").exists()).toBe(
      false,
    );
  });

  it("shows the back button from the second step (no showBackButton on the step)", async () => {
    const wrapper = getWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    expect(wrapper.find("[data-testid='repetitive-flow-back']").exists()).toBe(
      true,
    );
  });

  it("hides the back button when the step sets showBackButton: false", async () => {
    const config = {
      label: "repetitiveForm.omnibus-title",
      repeatable: true,
      steps: [
        {
          key: "work",
          label: "repetitiveForm.step-work",
          entityType: Entitytyping.Work,
          createForm: "GetWorkCreationForm",
          showBackButton: false,
        },
        {
          key: "expression",
          entityType: Entitytyping.Expression,
          createForm: "GetExpressionCreationForm",
        },
      ],
    };
    const wrapper = shallowMount(RepetitiveFlow, {
      props: { open: true, config },
      global: {
        mocks: { $t: (k: string) => k },
        renderStubDefaultSlot: true,
        stubs: { RepetitiveStepField: false },
      },
    });
    await startBranch(wrapper);
    expect(field(wrapper).props("step").key).toBe("work");
    expect(wrapper.find("[data-testid='repetitive-flow-back']").exists()).toBe(
      false,
    );
  });

  it("keeps the flow's name as the modal title during a step (the strip shows the position)", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    expect(modal(wrapper).props("title")).toBe("repetitiveForm.omnibus-title");
  });

  it("marks the current step and checks the finished ones", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    const items = wrapper.findAll("[data-testid='repetitive-flow-steps'] li");
    expect(items[0].attributes("aria-current")).toBeUndefined();
    expect(items[0].find("[data-testid='step-done']").exists()).toBe(true);
    expect(items[1].attributes("aria-current")).toBe("step");
    expect(items[1].find("[data-testid='step-done']").exists()).toBe(false);
  });

  // pickers card WizardSteps: "1. Type" chips in the header; current filled
  // (accent-dark: white on the accent is 2.8:1 on vlacc), done white with the
  // strong accent, to come a faded white (secondary text: muted is 4.2:1)
  it("shows the steps as chips in the modal header", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    const strip = wrapper.find("[data-testid='header-extra'] [data-testid='repetitive-flow-steps']");
    expect(strip.exists()).toBe(true);
    const [done, current] = strip.findAll("li");
    expect(current.text()).toContain("2. expression");
    expect(current.classes()).toEqual(expect.arrayContaining(["rounded-overlay", "bg-accent-dark", "text-text-on-accent"]));
    expect(done.classes()).toEqual(expect.arrayContaining(["bg-surface", "text-text-accent-strong"]));
  });

  it("fades the steps still to come", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    const todo = wrapper.findAll("[data-testid='repetitive-flow-steps'] li")[1];
    expect(todo.classes()).toEqual(expect.arrayContaining(["bg-surface/55", "text-text-secondary"]));
  });

  it("renders a numbered step strip with step labels during a step", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    const strip = wrapper.find("[data-testid='repetitive-flow-steps']");
    expect(strip.text()).toContain("repetitiveForm.step-work");
    expect(strip.text()).toContain("expression"); // key fallback
    expect(strip.text()).toContain("1");
    expect(strip.text()).toContain("2");
  });

  it("advances to the expression step when the field emits selected, with a scope filter", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-1", label: "HP" }]);
    await flushPromises();
    expect(useRepetitiveForm().currentStepIndex.value).toBe(1);
    expect(field(wrapper).props("step").key).toBe("expression");
    expect(field(wrapper).props("scopeFilter")).toEqual({
      type: "selection",
      key: ["elody:1|relations.refWork.key"],
      value: ["work-1"],
      match_exact: true,
    });
  });

  it("records a created entity with a derived label and details, then advances", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("created", {
      id: "work-9",
      intialValues: { title: "Mooi werk", record_type: "tekst" },
    });
    await wrapper.vm.$nextTick();
    expect(useRepetitiveForm().currentBranch.value.entities.work[0]).toEqual({
      key: "work",
      id: "work-9",
      type: Entitytyping.Work,
      label: "Mooi werk",
      details: [{ label: "record_type", value: "tekst" }],
      values: { title: "Mooi werk", record_type: "tekst" },
      isNew: true,
    });
    expect(useRepetitiveForm().currentStepIndex.value).toBe(1);
  });

  it("adds the finished chain to the rail and starts the next one on step 1", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    expect(useRepetitiveForm().branches.value).toHaveLength(1);
    expect(overview(wrapper).exists()).toBe(true);
    expect(overview(wrapper).props("branches")).toHaveLength(1);
    expect(field(wrapper).props("step").key).toBe("work");
  });

  it("starts a new branch by itself after a chain (no add-another)", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(useRepetitiveForm().currentStepIndex.value).toBe(0);
    expect(field(wrapper).exists()).toBe(true);
  });

  it("opens the finalize form with heading and prefilled relations on finish", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    await finish(wrapper);
    await flushPromises();
    expect(form(wrapper).exists()).toBe(true);
    expect(form(wrapper).props("dynamicFormQuery")).toBe(
      "GetManifestationCreationForm",
    );
    expect(form(wrapper).props("emitEntityCreated")).toBe(true);
    expect(form(wrapper).props("prefilledFormValues")).toEqual({
      relationValues: {
        refExpressions: [
          { key: "expr-1", type: "refExpressions", editStatus: "new" },
        ],
      },
      intialValues: {},
    });
    expect(
      wrapper.find("[data-testid='repetitive-flow-finalize-heading']").text(),
    ).toBe("repetitiveForm.finalize-omnibus");
  });

  // opened from the menu there is no host; a flow with nothing to link to one
  // must still reach its finalize screen
  it("finalizes without a host when no step links to the host", async () => {
    routeMocks.id = undefined;
    try {
      const wrapper = getWrapper();
      await completeOneBranch(wrapper);
      await finish(wrapper);
      expect(
        wrapper.find("[data-testid='repetitive-flow-finalize-heading']").exists(),
      ).toBe(true);
    } finally {
      routeMocks.id = "org-1";
    }
  });

  it("goes back from the second step to the first via the back button", async () => {
    const wrapper = getWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("expression");
    await wrapper.find("[data-testid='repetitive-flow-back']").trigger("click");
    expect(field(wrapper).props("step").key).toBe("work");
  });

  it("goes back from the first step by discarding the branch in progress, staying on step 1", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-2" }]);
    await flushPromises();
    await wrapper.find("[data-testid='repetitive-flow-back']").trigger("click");
    await wrapper.find("[data-testid='repetitive-flow-back']").trigger("click");
    expect(field(wrapper).props("step").key).toBe("work");
    // the half-finished branch is discarded; the completed one remains
    expect(useRepetitiveForm().branches.value).toHaveLength(1);
    expect(useRepetitiveForm().currentBranch.value.entities).toEqual({});
  });

  it("removes a staged branch when the rail emits remove", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    overview(wrapper).vm.$emit("remove", 0);
    await wrapper.vm.$nextTick();
    expect(useRepetitiveForm().branches.value).toHaveLength(0);
    expect(overview(wrapper).props("branches")).toHaveLength(0);
  });

  it("returns to the steps from the finalize view via the back button", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    await finish(wrapper);
    await flushPromises();
    expect(form(wrapper).exists()).toBe(true);
    await wrapper
      .find("[data-testid='repetitive-flow-back-to-overview']")
      .trigger("click");
    expect(form(wrapper).exists()).toBe(false);
    expect(field(wrapper).exists()).toBe(true);
  });

  it("undoes the newest chain by deleting only the records it created", async () => {
    manageMocks.deleteEntity.mockClear();
    const wrapper = getWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]); // picked: kept
    await flushPromises();
    field(wrapper).vm.$emit("created", { id: "expr-new" }, "expression");
    await flushPromises();
    expect(overview(wrapper).props("undoable")).toBe(true);
    overview(wrapper).vm.$emit("undo", 0);
    await flushPromises();
    expect(manageMocks.deleteEntity).toHaveBeenCalledTimes(1);
    expect(manageMocks.deleteEntity).toHaveBeenCalledWith({
      id: "expr-new",
      type: "expression",
    });
    expect(useRepetitiveForm().branches.value).toHaveLength(0);
  });

  it("keeps the chain and reports when undo fails", async () => {
    manageMocks.deleteEntity.mockRejectedValueOnce(new Error("nope"));
    notificationMocks.displayErrorNotification.mockClear();
    const wrapper = getWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("created", { id: "expr-new" }, "expression");
    await flushPromises();
    overview(wrapper).vm.$emit("undo", 0);
    await flushPromises();
    expect(useRepetitiveForm().branches.value).toHaveLength(1);
    expect(notificationMocks.displayErrorNotification).toHaveBeenCalled();
  });

  it("ends undo at the next action (a step of the next chain)", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-2" }]);
    await flushPromises();
    expect(overview(wrapper).props("undoable")).toBe(false);
  });

  it("disables Save and close with a reason while a chain is half done", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-2" }]);
    await flushPromises();
    const button = wrapper.find("[data-testid='repetitive-flow-save-close']");
    expect(button.attributes("disabled")).toBeDefined();
    expect(button.attributes("tooltiplabel")).toBe(
      "repetitiveForm.finish-current-first",
    );
  });

  it("disables Save and close until a chain is complete", () => {
    const wrapper = getWrapper();
    expect(
      wrapper
        .find("[data-testid='repetitive-flow-save-close']")
        .attributes("disabled"),
    ).toBeDefined();
  });

  it("shows a completion note instead of step 1 once a non-repeatable flow has its chain", async () => {
    const wrapper = shallowMount(RepetitiveFlow, {
      props: { open: true, config: { ...omnibusConfig(), repeatable: false } },
      global: {
        mocks: { $t: (k: string) => k },
        renderStubDefaultSlot: true,
        stubs: { RepetitiveStepField: false },
      },
    });
    await completeOneBranch(wrapper);
    expect(field(wrapper).exists()).toBe(false);
    expect(
      wrapper.find("[data-testid='repetitive-flow-complete']").exists(),
    ).toBe(true);
  });

  it("asks for confirmation before closing once a branch has been staged", async () => {
    confirmMocks.confirm.mockResolvedValue("confirm");
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    modal(wrapper).vm.$emit("close");
    await flushPromises();
    expect(confirmMocks.confirm).toHaveBeenCalledTimes(1);
    expect(confirmMocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "confirm.close-guided-flow.title" }),
    );
    expect(wrapper.emitted("close")).toBeTruthy();
  });

  it("offers Save and close in the close confirmation when completed items are unsaved", async () => {
    confirmMocks.confirm.mockResolvedValue("secondary");
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    modal(wrapper).vm.$emit("close");
    await flushPromises();
    expect(confirmMocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "confirm.close-guided-flow.message-unsaved",
        secondaryLabel: "repetitiveForm.save-and-close",
        secondaryButtonStyle: "commit",
      }),
    );
    expect(wrapper.emitted("close")).toBeFalsy();
    expect(
      wrapper.find("[data-testid='repetitive-flow-finalize-heading']").exists(),
    ).toBe(true);
  });

  it("offers no Save and close while the current item is unfinished", async () => {
    confirmMocks.confirm.mockResolvedValue("cancel");
    const wrapper = getWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    modal(wrapper).vm.$emit("close");
    await flushPromises();
    expect(confirmMocks.confirm).toHaveBeenCalledWith(
      expect.not.objectContaining({ secondaryLabel: expect.anything() }),
    );
  });

  it("does not close when user cancels the confirmation", async () => {
    confirmMocks.confirm.mockResolvedValue("cancel");
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    modal(wrapper).vm.$emit("close");
    await flushPromises();
    expect(confirmMocks.confirm).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted("close")).toBeFalsy();
  });

  it("closes immediately without confirmation when nothing is staged", async () => {
    const wrapper = getWrapper();
    modal(wrapper).vm.$emit("close");
    await wrapper.vm.$nextTick();
    expect(confirmMocks.confirm).not.toHaveBeenCalled();
    expect(wrapper.emitted("close")).toBeTruthy();
  });

  it("emits finished when the finalize form creates the manifestation", async () => {
    const wrapper = getWrapper();
    await completeOneBranch(wrapper);
    await finish(wrapper);
    await flushPromises();
    form(wrapper).vm.$emit("entityCreated", { id: "manif-1" });
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("finished")?.[0]).toEqual([{ id: "manif-1" }]);
  });
});

const linearConfig = () => ({
  label: "repetitiveForm.linear-title",
  repeatable: false,
  linear: true,
  routeToStep: "work",
  steps: [
    {
      key: "work",
      label: "repetitiveForm.step-work",
      entityType: Entitytyping.Work,
      createForm: "GetWorkForm",
    },
    {
      key: "expression",
      label: "repetitiveForm.step-expression",
      entityType: Entitytyping.Expression,
      createForm: "GetExpressionForm",
      relations: [
        {
          to: "work",
          relationType: "refWork",
          createWhen: RepetitiveRelationTrigger.Always,
        },
      ],
    },
    {
      key: "manifestation",
      label: "repetitiveForm.step-manifestation",
      entityType: Entitytyping.Manifestation,
      createForm: "GetManifestationForm",
      relations: [
        {
          to: "expression",
          relationType: "refExpressions",
          createWhen: RepetitiveRelationTrigger.Always,
        },
      ],
    },
  ],
});

const getLinearWrapper = () =>
  shallowMount(RepetitiveFlow, {
    props: { open: true, config: linearConfig() },
    global: {
      mocks: { $t: (k: string) => k },
      renderStubDefaultSlot: true,
      stubs: { RepetitiveStepField: false },
    },
  });

// Every non-linear flow now opens on step 1 (guided-flow.md); startOnFirstStep
// no longer changes anything but stays accepted in the config.
describe("RepetitiveFlow — startOnFirstStep", () => {
  const getStartOnFirstStepWrapper = () =>
    shallowMount(RepetitiveFlow, {
      props: {
        open: true,
        config: { ...omnibusConfig(), startOnFirstStep: true },
      },
      global: {
        mocks: { $t: (k: string) => k },
        renderStubDefaultSlot: true,
        stubs: { RepetitiveStepField: false },
      },
    });

  beforeEach(() => {
    useRepetitiveForm().resetFlow();
  });

  it("opens directly on the first step", () => {
    const wrapper = getStartOnFirstStepWrapper();
    expect(field(wrapper).exists()).toBe(true);
    expect(field(wrapper).props("step").key).toBe("work");
  });

  it("puts the finished chain in the rail", async () => {
    const wrapper = getStartOnFirstStepWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("selected", [{ id: "expr-1" }]);
    await flushPromises();
    expect(overview(wrapper).exists()).toBe(true);
    expect(overview(wrapper).props("branches")).toHaveLength(1);
    // not a linear flow: it must not shortcut to `finished`
    expect(wrapper.emitted("finished")).toBeUndefined();
  });

  it("opens on the first step when the flag is absent too", () => {
    const wrapper = getWrapper();
    expect(field(wrapper).props("step").key).toBe("work");
  });

});

describe("RepetitiveFlow — linear mode", () => {
  beforeEach(() => {
    useRepetitiveForm().resetFlow();
  });

  it("opens directly on the first step (no overview) when linear", () => {
    const wrapper = getLinearWrapper();
    expect(overview(wrapper).exists()).toBe(false);
    expect(field(wrapper).exists()).toBe(true);
    expect(field(wrapper).props("step").key).toBe("work");
  });

  it("advances through the three steps and emits finished with the route target (work)", async () => {
    const wrapper = getLinearWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("expression");
    field(wrapper).vm.$emit("selected", [{ id: "expr-1" }]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("manifestation");
    field(wrapper).vm.$emit("selected", [{ id: "manif-1" }]);
    await flushPromises();
    expect(wrapper.emitted("finished")?.[0]?.[0]).toMatchObject({
      id: "work-1",
      type: Entitytyping.Work,
    });
    expect(overview(wrapper).exists()).toBe(false);
  });

  it("creating the entity at the last step also finishes and routes to the target", async () => {
    const wrapper = getLinearWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("selected", [{ id: "expr-1" }]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("manifestation");
    // create (rather than select) the final manifestation
    field(wrapper).vm.$emit("created", {
      id: "manif-9",
      intialValues: { title: "New" },
    });
    await flushPromises();
    expect(wrapper.emitted("finished")?.[0]?.[0]).toMatchObject({
      id: "work-1",
      type: Entitytyping.Work,
    });
  });

  it("does not add relations after create — the relation rides on the create prefill", async () => {
    manageMocks.addRelations.mockClear();
    const wrapper = getLinearWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    // the expression create form is prefilled with the refWork relation, so the
    // single create call links it; no extra (replacing) relation call is made
    expect(field(wrapper).props("createPrefill")).toEqual({
      relationValues: {
        refWork: [{ key: "work-1", type: "refWork", editStatus: "new" }],
      },
    });
    field(wrapper).vm.$emit("created", {
      id: "expr-9",
      intialValues: { title: "E" },
    });
    await flushPromises();
    expect(manageMocks.addRelations).not.toHaveBeenCalled();
  });

  it("resets the store and local state when the modal closes", async () => {
    const wrapper = getLinearWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    expect(useRepetitiveForm().currentBranch.value.entities.work).toBeTruthy();

    await wrapper.setProps({ open: false });
    await flushPromises();

    expect(useRepetitiveForm().flowConfig.value).toBeNull();
    expect(useRepetitiveForm().currentBranch.value.entities).toEqual({});
    expect(useRepetitiveForm().currentStepIndex.value).toBe(0);
    expect(useRepetitiveForm().branches.value).toEqual([]);
  });
});

const bulkConfig = () => ({
  label: "repetitiveForm.bulk-works-title",
  repeatable: true,
  steps: [
    {
      key: "work",
      label: "repetitiveForm.step-work",
      entityType: Entitytyping.Work,
      createForm: "GetWorkForm",
      // no pickerQuery → create-only (nothing to search)
      creatableTypes: [
        {
          label: "x",
          entityType: Entitytyping.Work,
          createForm: "GetWorkForm",
        },
      ],
    },
  ],
  // no finalize
});

const getBulkWrapper = () =>
  shallowMount(RepetitiveFlow, {
    props: { open: true, config: bulkConfig() },
    global: {
      mocks: { $t: (k: string) => k },
      renderStubDefaultSlot: true,
      stubs: { RepetitiveStepField: false },
    },
  });

describe("RepetitiveFlow — create-only / no finalize", () => {
  beforeEach(() => {
    useRepetitiveForm().resetFlow();
  });

  it("treats a step without a pickerQuery as create-only (skipSearch)", async () => {
    const wrapper = getBulkWrapper();
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(field(wrapper).props("step").key).toBe("work");
    expect(field(wrapper).props("skipSearch")).toBe(true);
  });

  it("emits finished on finish when there is no finalize config", async () => {
    const wrapper = getBulkWrapper();
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    // create the entity (persisted per-step) → branch pushed, back to overview
    field(wrapper).vm.$emit("created", {
      id: "work-1",
      intialValues: { title: "W1" },
    });
    await flushPromises();
    expect(overview(wrapper).exists()).toBe(true);
    expect(useRepetitiveForm().branches.value).toHaveLength(1);
    // finishing a flow with no finalize emits "finished" with an empty payload
    // (no container entity) so the host can honor refetchOnFinish and close
    await finish(wrapper);
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("finished")).toBeTruthy();
    expect(wrapper.emitted("finished")?.[0]).toEqual([{}]);
    expect(form(wrapper).exists()).toBe(false);
  });
});

// the podiumnet shape: pick an existing user, then a metadataOnly step
// collects role/function and links them to the flow's host entity (the org
// page the flow was launched from — route param "id", mocked as "org-1").
// Non-linear, matching the real GetRepetitiveFormForContactPersonRole query:
// the relation link only commits once "Afronden" is clicked on the overview.
const metadataOnlyConfig = () => ({
  label: "repetitiveForm.contact-person-title",
  repeatable: true,
  steps: [
    {
      key: "user",
      label: "repetitiveForm.step-user",
      entityType: Entitytyping.User,
      createForm: "GetUserForm",
      pickerQuery: "GetUsersForPicker",
    },
    {
      key: "role",
      label: "repetitiveForm.step-role",
      entityType: Entitytyping.User,
      createForm: "GetContactPersonRoleFieldsForm",
      metadataOnly: true,
      relations: [
        {
          to: "user",
          relationType: "refUsers",
          createWhen: RepetitiveRelationTrigger.OnSelect,
          metadataFields: [
            {
              formMetadataKey: "role",
              relationMetadataKey: "roles",
              asArray: true,
            },
            { formMetadataKey: "function", relationMetadataKey: "function" },
          ],
        },
      ],
    },
  ],
});

const getMetadataOnlyWrapper = () =>
  shallowMount(RepetitiveFlow, {
    props: { open: true, config: metadataOnlyConfig() },
    global: {
      mocks: { $t: (k: string) => k },
      renderStubDefaultSlot: true,
      stubs: { RepetitiveStepField: false },
    },
  });

describe("RepetitiveFlow — metadataOnly step", () => {
  beforeEach(() => {
    useRepetitiveForm().resetFlow();
    manageMocks.addRelations.mockClear();
    manageMocks.addRelations.mockResolvedValue(undefined);
    notificationMocks.displayErrorNotification.mockClear();
    routeMocks.id = "org-1";
    useEntitySingle().setEntityUuid(undefined as unknown as string);
    useModalActions().setCallbackFunctions(undefined);
  });

  const pickUserAndSubmitRole = async (
    wrapper: ReturnType<typeof getMetadataOnlyWrapper>,
    values: Record<string, unknown> = {
      role: "booker_admin",
      function: "Coordinator",
    },
  ) => {
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "user-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("metadataSubmitted", values);
    await flushPromises();
  };

  it("shows a metadataOnly step's dropdown values by their option labels in the overview", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "user-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit(
      "metadataSubmitted",
      { role: "admin", function: ["programmer_music", "technical"], note: "Free text" },
      [
        {
          key: "role",
          inputField: {
            options: [{ label: "metadata.labels.roles-options.admin", value: "admin" }],
          },
        },
        {
          key: "function",
          inputField: {
            options: [
              { label: "metadata.labels.user-function.programmer_music", value: "programmer_music" },
              { label: "metadata.labels.user-function.technical", value: "technical" },
            ],
          },
        },
        { key: "note", inputField: { options: null } },
      ],
    );
    await flushPromises();

    const [branch] = overview(wrapper).props("branches");
    expect(branch.entities.role[0].details).toEqual([
      { label: "metadata.labels.role", value: "metadata.labels.roles-options.admin" },
      {
        label: "metadata.labels.function",
        value: "metadata.labels.user-function.programmer_music, metadata.labels.user-function.technical",
      },
      { label: "metadata.labels.note", value: "Free text" },
    ]);
  });

  it("advances to the metadataOnly step after picking the user", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "user-1" }]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("role");
    expect(manageMocks.addRelations).not.toHaveBeenCalled();
  });

  it("does not persist the relation when the metadataOnly step submits — only stages it", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    // back on the overview; nothing committed yet
    expect(overview(wrapper).exists()).toBe(true);
    expect(manageMocks.addRelations).not.toHaveBeenCalled();
  });

  it("links the host entity (falling back to the route param) to the picked user with metadata once Afronden is clicked", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    await finish(wrapper);
    await flushPromises();
    expect(manageMocks.addRelations).toHaveBeenCalledWith({
      context: { skipGlobalErrorHandling: true },
      entityId: "org-1",
      relations: [
        {
          key: "user-1",
          type: "refUsers",
          editStatus: "new",
          metadata: [
            { key: "roles", value: ["booker_admin"] },
            { key: "function", value: "Coordinator" },
          ],
        },
      ],
    });
  });

  // the "add author" shape: the picker step has no maxSelection, so several
  // people/corporations can be ticked in one pass and the single relation
  // metadata form that follows applies to all of them
  it("stages every entity of a multi-select pass as its own overview row", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [
      { id: "user-1", label: "Jan" },
      { id: "user-2", label: "Piet" },
      { id: "user-3", label: "VZW Boekenclub" },
    ]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("role");
    field(wrapper).vm.$emit("metadataSubmitted", { role: "booker_admin" });
    await flushPromises();

    expect(overview(wrapper).exists()).toBe(true);
    expect(overview(wrapper).props("branches")).toHaveLength(3);
  });

  it("links the host entity to every entity of a multi-select pass on Afronden", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "user-1" }, { id: "user-2" }]);
    await flushPromises();
    field(wrapper).vm.$emit("metadataSubmitted", { role: "booker_admin" });
    await flushPromises();
    await finish(wrapper);
    await flushPromises();

    const metadata = [{ key: "roles", value: ["booker_admin"] }];
    expect(manageMocks.addRelations).toHaveBeenCalledTimes(2);
    expect(manageMocks.addRelations).toHaveBeenNthCalledWith(1, {
      context: { skipGlobalErrorHandling: true },
      entityId: "org-1",
      relations: [
        { key: "user-1", type: "refUsers", editStatus: "new", metadata },
      ],
    });
    expect(manageMocks.addRelations).toHaveBeenNthCalledWith(2, {
      context: { skipGlobalErrorHandling: true },
      entityId: "org-1",
      relations: [
        { key: "user-2", type: "refUsers", editStatus: "new", metadata },
      ],
    });
  });

  it("prefers the resolved entity uuid over the route param for the host entity", async () => {
    // matches useBulkOperationsActionsBar's getCurrentEntityId precedence:
    // the SingleEntity page's resolved uuid isn't always the same as the
    // route param, so it must win when set
    useEntitySingle().setEntityUuid("org-resolved-uuid");
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper, { role: "booker_admin" });
    await finish(wrapper);
    await flushPromises();
    expect(manageMocks.addRelations).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: "org-resolved-uuid" }),
    );
  });

  // opening a picked entity in the EntityDetailModal makes its EntitySingle
  // claim the module-scoped single-entity state, so reading it at Afronden
  // time posted the relations onto the entity that was peeked at
  it("keeps the host entity resolved when the flow opened, even if the single-entity state changes mid-flow", async () => {
    useEntitySingle().setEntityUuid("W-HOST");
    const wrapper = getMetadataOnlyWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("selected", [{ id: "user-1" }]);
    await flushPromises();
    useEntitySingle().setEntityUuid("PERS-PEEKED");
    field(wrapper).vm.$emit("metadataSubmitted", { role: "booker_admin" });
    await flushPromises();
    await finish(wrapper);
    await flushPromises();

    expect(manageMocks.addRelations).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: "W-HOST" }),
    );
  });

  it("never links the host entity to itself", async () => {
    useEntitySingle().setEntityUuid("user-1");
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    await finish(wrapper);
    await flushPromises();

    expect(manageMocks.addRelations).not.toHaveBeenCalled();
    expect(wrapper.emitted("finished")).toBeTruthy();
  });

  // the collection-api rejects a relation whose metadata does not match the
  // document's schema; the generic "something went wrong" text hides which
  // field it was, so the API's own message has to reach the user
  it("surfaces the API message when committing the relation fails", async () => {
    manageMocks.addRelations.mockRejectedValue({
      graphQLErrors: [
        {
          extensions: {
            response: {
              body: { message: "'technician' is not of type 'array'" },
            },
          },
        },
      ],
    });
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    await finish(wrapper);
    await flushPromises();

    expect(notificationMocks.displayErrorNotification).toHaveBeenCalledWith(
      "repetitiveForm.finish-failed-title",
      "'technician' is not of type 'array'",
    );
    // the overview stays open so the staged branches survive a retry
    expect(overview(wrapper).exists()).toBe(true);
  });

  it("shows an error code's translation instead of the raw code string", async () => {
    const raw = "W5011 | message:Not allowed - Not allowed";
    errorCodeMocks.getMessageAndCodeFromErrorString.mockResolvedValueOnce({
      code: "W5011",
      message: "Validation failed: Not allowed",
    });
    manageMocks.addRelations.mockRejectedValue({
      graphQLErrors: [
        { extensions: { response: { status: 400, body: { message: raw } } } },
      ],
    });
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    await finish(wrapper);
    await flushPromises();

    expect(
      errorCodeMocks.getMessageAndCodeFromErrorString,
    ).toHaveBeenCalledWith(raw);
    expect(notificationMocks.displayErrorNotification).toHaveBeenCalledTimes(1);
    expect(notificationMocks.displayErrorNotification).toHaveBeenCalledWith(
      "repetitiveForm.finish-failed-title",
      "Validation failed: Not allowed",
    );
  });

  // the global error interceptor always reports these, whatever the context
  it.each([401, 500])(
    "leaves a %i to the global error handling",
    async (status) => {
      manageMocks.addRelations.mockRejectedValue({
        graphQLErrors: [
          { extensions: { response: { status, body: { message: "boom" } } } },
        ],
      });
      const wrapper = getMetadataOnlyWrapper();
      await pickUserAndSubmitRole(wrapper);
      await finish(wrapper);
      await flushPromises();

      expect(notificationMocks.displayErrorNotification).not.toHaveBeenCalled();
      expect(overview(wrapper).exists()).toBe(true);
    },
  );

  it("does not commit to an empty host id when the host entity cannot be resolved", async () => {
    routeMocks.id = undefined;
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    await finish(wrapper);
    await flushPromises();

    expect(manageMocks.addRelations).not.toHaveBeenCalled();
    expect(notificationMocks.displayErrorNotification).toHaveBeenCalled();
  });

  it("does not persist a relation removed from the overview before Afronden is clicked", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    overview(wrapper).vm.$emit("remove", 0);
    await wrapper.vm.$nextTick();
    await finish(wrapper);
    await flushPromises();
    expect(manageMocks.addRelations).not.toHaveBeenCalled();
  });

  it("invokes the bulk-operation's refetch callbacks after linking the relation, so the launching page's list updates", async () => {
    // set up the way useBulkOperationsActionsBar's initializeGeneralProperties
    // does before opening the modal (refetchParentEntity/refetchEntities)
    const refetchParentEntity = vi.fn();
    const refetchLibrary = vi.fn();
    useModalActions().setCallbackFunctions([
      refetchParentEntity,
      refetchLibrary,
    ]);
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper, { role: "booker_admin" });
    await finish(wrapper);
    await flushPromises();
    expect(refetchParentEntity).toHaveBeenCalledTimes(1);
    expect(refetchLibrary).toHaveBeenCalledTimes(1);
  });

  it("stages the submitted field values as details, since the step has no entity of its own to display", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper);
    const branch = useRepetitiveForm().branches.value[0];
    expect(branch.entities.role[0]).toMatchObject({
      key: "role",
      id: "",
      isNew: false,
      details: [
        { label: "metadata.labels.role", value: "booker_admin" },
        { label: "metadata.labels.function", value: "Coordinator" },
      ],
    });
  });

  // every field the user actually filled in shows up, including ticked
  // checkboxes; the label key is hyphenated because that is the convention the
  // metadata.labels.* translations use (no underscored keys exist)
  it("stages every filled-in field as a detail, with hyphenated label keys", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper, {
      function: "auteur",
      main_author: true,
      on_label: true,
      instrument: "piano",
    });
    const branch = useRepetitiveForm().branches.value[0];
    expect(branch.entities.role[0].details).toEqual([
      { label: "metadata.labels.function", value: "auteur" },
      { label: "metadata.labels.main-author", value: "✓" },
      { label: "metadata.labels.on-label", value: "✓" },
      { label: "metadata.labels.instrument", value: "piano" },
    ]);
  });

  it("leaves out fields the user did not fill in, including unticked checkboxes", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper, {
      function: "auteur",
      main_author: false,
      on_label: undefined,
      instrument: "",
    });
    const branch = useRepetitiveForm().branches.value[0];
    expect(branch.entities.role[0].details).toEqual([
      { label: "metadata.labels.function", value: "auteur" },
    ]);
  });

  it("finishes the flow after Afronden, since there is no finalize step (the host closes the modal)", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await pickUserAndSubmitRole(wrapper, { role: "booker_member" });
    await finish(wrapper);
    await flushPromises();
    // a no-finalize flow emits `finished` (not a bare `close`) so the host can
    // both close the modal and run the refetch callbacks on the way out
    expect(wrapper.emitted("finished")).toBeTruthy();
  });

  it("still shows the role step and defers the relation to Afronden when a new user is created instead of picked — create and pick behave identically", async () => {
    const wrapper = getMetadataOnlyWrapper();
    await startBranch(wrapper);
    field(wrapper).vm.$emit("created", { id: "user-new-1" });
    await flushPromises();
    // advances to the role step just like a picked user would — the
    // created user has no relation of its own yet
    expect(field(wrapper).props("step").key).toBe("role");
    expect(manageMocks.addRelations).not.toHaveBeenCalled();
    field(wrapper).vm.$emit("metadataSubmitted", { role: "booker_admin" });
    await flushPromises();
    await finish(wrapper);
    await flushPromises();
    expect(manageMocks.addRelations).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: "org-1",
        relations: [expect.objectContaining({ key: "user-new-1" })],
      }),
    );
  });
});


// A flow that hands its result back to whoever opened it (e.g. the WYSIWYG tag
// button) instead of routing to the picked entity or relating it to a host.
const returnsSelectionConfig = () => ({
  label: "repetitiveForm.tag-wem-title",
  repeatable: false,
  linear: true,
  returnsSelection: true,
  steps: [
    {
      key: "work",
      label: "repetitiveForm.step-work",
      entityType: Entitytyping.Work,
      terminalActionLabel: "repetitiveForm.tag-this-work",
    },
    {
      key: "expression",
      label: "repetitiveForm.step-expression",
      entityType: Entitytyping.Expression,
      terminalActionLabel: "repetitiveForm.tag-this-expression",
    },
    {
      key: "manifestation",
      label: "repetitiveForm.step-manifestation",
      entityType: Entitytyping.Manifestation,
      terminalActionLabel: "repetitiveForm.tag-this-manifestation",
    },
  ],
});

describe("RepetitiveFlow — returnsSelection", () => {
  const getReturningWrapper = () =>
    shallowMount(RepetitiveFlow, {
      props: { open: true, config: returnsSelectionConfig() },
      global: {
        mocks: { $t: (k: string) => k },
        renderStubDefaultSlot: true,
        stubs: { RepetitiveStepField: false },
      },
    });

  beforeEach(() => {
    useRepetitiveForm().resetFlow();
    confirmMocks.confirm.mockReset();
    manageMocks.createEntity.mockClear();
    manageMocks.addRelations.mockClear();
  });

  it("ends the flow at the first step with the raw picked entity", async () => {
    const wrapper = getReturningWrapper();
    const work = {
      id: "work-1",
      type: Entitytyping.Work,
      intialValues: { title: "Het verdriet van België" },
    };
    field(wrapper).vm.$emit("terminalSelected", [work]);
    await flushPromises();
    expect(wrapper.emitted("finished")?.[0]).toEqual([work]);
  });

  it("ends the flow from a later step, after drilling down", async () => {
    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    expect(field(wrapper).props("step").key).toBe("expression");
    const expression = { id: "expr-1", type: Entitytyping.Expression };
    field(wrapper).vm.$emit("terminalSelected", [expression]);
    await flushPromises();
    expect(wrapper.emitted("finished")?.[0]).toEqual([expression]);
  });

  it("returns the picked entity instead of routing when the last step is confirmed", async () => {
    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("selected", [{ id: "expr-1" }]);
    await flushPromises();
    const manifestation = {
      id: "manif-1",
      type: Entitytyping.Manifestation,
      intialValues: { title: "1e druk" },
    };
    field(wrapper).vm.$emit("selected", [manifestation]);
    await flushPromises();
    // the raw item, not the staged summary: the caller needs type + intialValues
    expect(wrapper.emitted("finished")?.[0]).toEqual([manifestation]);
  });

  it("returns the raw picker item, so the caller can read its relations", async () => {
    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("selected", [{ id: "expr-1" }]);
    await flushPromises();
    const manifestation = {
      id: "manif-1",
      type: Entitytyping.Manifestation,
      relationValues: { isManifestationOf: [{ key: "expr-1" }] },
    };
    field(wrapper).vm.$emit(
      "selected",
      [{ id: "manif-1", label: "1e druk" }],
      [manifestation],
    );
    await flushPromises();
    expect(wrapper.emitted("finished")?.[0]).toEqual([manifestation]);
  });

  it("returns the entity created on the last step", async () => {
    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("selected", [{ id: "expr-1" }]);
    await flushPromises();
    const created = {
      id: "manif-2",
      intialValues: { title: "2e druk" },
      relationValues: {},
    };
    field(wrapper).vm.$emit("created", created, Entitytyping.Manifestation);
    await flushPromises();
    expect(wrapper.emitted("finished")?.[0]).toEqual([
      { ...created, type: Entitytyping.Manifestation },
    ]);
  });

  it("prefills the create form with the values the caller handed in", async () => {
    const wrapper = shallowMount(RepetitiveFlow, {
      props: {
        open: true,
        config: returnsSelectionConfig(),
        createPrefill: { intialValues: { title: "Het verdriet" } },
      },
      global: {
        mocks: { $t: (k: string) => k },
        renderStubDefaultSlot: true,
        stubs: { RepetitiveStepField: false },
      },
    });
    await flushPromises();
    expect(field(wrapper).props("createPrefill")).toEqual({
      relationValues: {},
      intialValues: { title: "Het verdriet" },
    });
  });

  it("never creates or relates anything on the way out", async () => {
    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    field(wrapper).vm.$emit("terminalSelected", [{ id: "expr-1" }]);
    await flushPromises();
    expect(manageMocks.createEntity).not.toHaveBeenCalled();
    expect(manageMocks.addRelations).not.toHaveBeenCalled();
  });

  it("closes without a confirmation prompt — nothing was created to lose", async () => {
    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("selected", [{ id: "work-1" }]);
    await flushPromises();
    wrapper.findComponent({ name: "RepetitiveStepModal" }).vm.$emit("close");
    await flushPromises();
    expect(confirmMocks.confirm).not.toHaveBeenCalled();
    expect(wrapper.emitted("close")).toBeTruthy();
  });
});

describe("RepetitiveFlow — shared state cleanup on close", () => {
  const picker = useEntityPickerModal();

  const getReturningWrapper = () =>
    shallowMount(RepetitiveFlow, {
      props: { open: true, config: returnsSelectionConfig() },
      global: {
        mocks: { $t: (k: string) => k },
        renderStubDefaultSlot: true,
        stubs: { RepetitiveStepField: false },
      },
    });

  beforeEach(() => {
    useRepetitiveForm().resetFlow();
    picker.resetState();
  });

  it("hands the picker state back to its initial values when the flow closes", async () => {
    const wrapper = getReturningWrapper();
    // the flow claimed the shared picker state on open
    expect(picker.getEntityId()).toBe("repetitive-flow");

    field(wrapper).vm.$emit("terminalSelected", [{ id: "work-1" }]);
    await flushPromises();
    await wrapper.setProps({ open: false });

    expect(picker.getEntityId()).toBe("");
    expect(picker.getRelationType()).toBe("no-type-set");
    expect(picker.getAcceptedTypes()).toEqual([]);
    expect(picker.getRefetchEntitiesFunction()).toBeUndefined();
  });

  it("clears its own picker selection so the next flow does not inherit it", async () => {
    const { enqueueItemForBulkProcessing, getEnqueuedItems } =
      useBulkOperations();
    enqueueItemForBulkProcessing(
      BulkOperationsContextEnum.GuidedFlowStepPicker,
      { id: "work-1", type: Entitytyping.Work },
    );
    const wrapper = getReturningWrapper();
    await wrapper.setProps({ open: false });

    expect(
      getEnqueuedItems(BulkOperationsContextEnum.GuidedFlowStepPicker),
    ).toEqual([]);
  });

  it("does not touch the current-entity singleton — the page underneath still owns it", async () => {
    // clearing it would blank the entity the user is still looking at, which
    // ListItem, DeleteButton, EntityHeaderButton and BaseInputAutocomplete read
    useEntitySingle().setEntityUuid("W-YA4VJ6H42O");
    useEntitySingle().setEntityType("work_word");

    const wrapper = getReturningWrapper();
    field(wrapper).vm.$emit("terminalSelected", [{ id: "work-1" }]);
    await flushPromises();
    await wrapper.setProps({ open: false });

    expect(useEntitySingle().getEntityUuid()).toBe("W-YA4VJ6H42O");
    expect(useEntitySingle().getEntityType()).toBe("work_word");
  });

  it("leaves the shared state alone when no flow ever ran", async () => {
    picker.setEntityId("work-detail-page");
    // mounting closed runs reset() immediately; it must not clean up state it
    // never claimed
    shallowMount(RepetitiveFlow, {
      props: { open: false, config: returnsSelectionConfig() },
      global: { mocks: { $t: (k: string) => k }, renderStubDefaultSlot: true },
    });
    await flushPromises();

    expect(picker.getEntityId()).toBe("work-detail-page");
  });
});
