import { getValueForPanelMetadata } from "@/helpers";
import { type VisibleIf } from "@/generated-types/queries";

const useConditionalValidation = () => {
  // Returns true when the field configured with `visibleIf` should be shown.
  // The field is visible iff the initialValues entry named by `visibleIf.dependsOn`
  // currently holds one of the allowed `visibleIf.values`. When `visibleIf` is
  // absent, the field is always visible (backward-compatible default).
  const fieldIsVisibleByCondition = (
    visibleIf: VisibleIf | null | undefined,
    formId: string,
    mediafileViewerContext: string,
  ): boolean => {
    if (!visibleIf) return true;
    if (!formId || !visibleIf.dependsOn) return true;

    let currentValue: unknown;
    try {
      currentValue = getValueForPanelMetadata(
        visibleIf.dependsOn,
        formId,
        mediafileViewerContext,
      );
    } catch {
      return false;
    }

    if (currentValue === undefined || currentValue === null) return false;
    return (visibleIf.values ?? []).includes(String(currentValue));
  };

  return { fieldIsVisibleByCondition };
};

export { useConditionalValidation };
