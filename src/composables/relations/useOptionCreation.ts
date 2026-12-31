import { ref } from "vue";
import { useI18n } from "vue-i18n";
import type { DropdownOption, Entitytyping } from "@/generated-types/queries";
import { createEntityFromOptionMetadata } from "@/composables/createEntityFromOptionMetadata";
import { useConfirmModal } from "@/composables/useConfirmModal";
import { useManageEntities } from "@/composables/useManageEntities";

export type OptionCreationConfig = {
  entityType?: string | null;
  labelKey?: string | null;
  extraMetadata?: unknown[] | null;
};

export const useOptionCreation = (config: () => OptionCreationConfig) => {
  const { t } = useI18n();
  const { confirm } = useConfirmModal();
  const { createEntity } = useManageEntities();
  const isCreating = ref<boolean>(false);

  const confirmCreation = async (label: string): Promise<boolean> => {
    const choice = await confirm({
      title: t("confirm.create-entity-from-dropdown.title", [label]),
      message: t("confirm.create-entity-from-dropdown.message", [label]),
      confirmLabel: t("confirm.create-entity-from-dropdown.confirm"),
      cancelLabel: t("confirm.create-entity-from-dropdown.cancel"),
      confirmButtonStyle: "commit",
    });
    return choice === "confirm";
  };

  const createOption = async (label: string): Promise<DropdownOption> => {
    const { entityType, labelKey, extraMetadata } = config();
    isCreating.value = true;
    try {
      const { uuid } = await createEntity({
        entityType: entityType as Entitytyping,
        metadata: createEntityFromOptionMetadata(
          labelKey,
          label,
          extraMetadata,
        ),
      });
      return { value: uuid, label };
    } finally {
      isCreating.value = false;
    }
  };

  return { isCreating, confirmCreation, createOption };
};
