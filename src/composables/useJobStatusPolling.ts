import { useQuery } from "@vue/apollo-composable";
import { computed, onScopeDispose, ref, watch, type Ref } from "vue";
import {
  JobStatusForEntityDocument,
  type JobStatusForEntityQuery,
} from "@/generated-types/queries";
import { useBaseNotification } from "@/composables/useBaseNotification";
import { useErrorCodes } from "@/composables/useErrorCodes";

const POLL_INTERVAL_MS = 10000;
// ponytail: fixed cutoff; a zip still queued after this many ms loses its toast
const NO_JOB_TIMEOUT_MS = 120000;
const TERMINAL_STATUSES = ["finished", "warning", "failed"];

export const useJobStatusPolling = (options: {
  enabled: Ref<boolean>;
  entityId: Ref<string>;
  entityType: Ref<string>;
  onJobCompleted: () => void;
}): void => {
  const {
    displayPersistentNotification,
    closeNotification,
    displaySuccessNotification,
    displayWarningNotification,
    displayErrorNotification,
  } = useBaseNotification();
  const { getMessageAndCodeFromErrorString } = useErrorCodes();

  const isPollingActive = ref(true);
  const notificationId = ref<number>();
  const hasObservedInProgress = ref(false);
  const hasSeenJob = ref(false);
  let noJobTimer: ReturnType<typeof setTimeout> | undefined;

  // Entities without a job (old downloads, a lost job_created event) would
  // otherwise poll forever.
  const startNoJobTimer = () => {
    clearTimeout(noJobTimer);
    noJobTimer = setTimeout(() => {
      if (!hasSeenJob.value) isPollingActive.value = false;
    }, NO_JOB_TIMEOUT_MS);
  };
  startNoJobTimer();
  onScopeDispose(() => clearTimeout(noJobTimer));

  const shouldPoll = computed(
    () => options.enabled.value && isPollingActive.value,
  );

  const { result, stop } = useQuery<JobStatusForEntityQuery>(
    JobStatusForEntityDocument,
    () => ({ id: options.entityId.value, type: options.entityType.value }),
    () => ({
      pollInterval: POLL_INTERVAL_MS,
      enabled: shouldPoll.value,
      fetchPolicy: "network-only",
    }),
  );

  // EntitySingle is reused across entities (e.g. a production navigating to
  // the download it just created), so every entity starts a fresh watch.
  watch(options.entityId, () => {
    if (notificationId.value !== undefined) {
      closeNotification(notificationId.value);
    }
    notificationId.value = undefined;
    hasObservedInProgress.value = false;
    hasSeenJob.value = false;
    isPollingActive.value = true;
    startNoJobTimer();
  });

  const describeOutcome = async (
    info: string | null | undefined,
    fallbackKey: string,
  ): Promise<string> => {
    if (!info) return fallbackKey;
    const { message } = await getMessageAndCodeFromErrorString(info);
    return message || fallbackKey;
  };

  watch(
    () => result.value?.jobStatusForEntity,
    async (jobPollResult) => {
      if (!jobPollResult) return;
      if (!jobPollResult.hasJob) {
        // Zips queued before the transcoder linked jobs at creation get
        // their link only once picked up, so "no job yet" is not finished.
        hasObservedInProgress.value = true;
        return;
      }
      hasSeenJob.value = true;

      if (!TERMINAL_STATUSES.includes(jobPollResult.status ?? "")) {
        hasObservedInProgress.value = true;
        if (notificationId.value === undefined) {
          notificationId.value = Date.now();
          displayPersistentNotification(
            notificationId.value,
            "job-status-polling.in-progress-title",
            "job-status-polling.in-progress-description",
            "warn",
          );
        }
        return;
      }

      isPollingActive.value = false;
      stop();

      if (!hasObservedInProgress.value && jobPollResult.status !== "failed") {
        // Already done before we started watching — nothing changed during this
        // page visit, so stay silent and skip the onJobCompleted refetch.
        // A failure is the exception: a job that fails fast can be terminal on
        // the very first poll, and its reason is what the user came here for.
        return;
      }

      if (notificationId.value !== undefined) {
        closeNotification(notificationId.value);
      }

      if (jobPollResult.status === "finished") {
        displaySuccessNotification(
          "job-status-polling.finished-title",
          "job-status-polling.finished-description",
        );
        options.onJobCompleted();
      } else {
        const isWarning = jobPollResult.status === "warning";
        const polledEntityId = options.entityId.value;
        const description = await describeOutcome(
          jobPollResult.info,
          `job-status-polling.${isWarning ? "warning" : "failed"}-description`,
        );
        if (options.entityId.value !== polledEntityId) return;
        if (isWarning) {
          displayWarningNotification(
            "job-status-polling.warning-title",
            description,
          );
        } else {
          displayErrorNotification(
            "job-status-polling.failed-title",
            description,
          );
        }
        options.onJobCompleted();
      }
    },
  );
};
