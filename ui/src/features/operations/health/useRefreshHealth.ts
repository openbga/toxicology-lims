import { useToast } from "@/components/Toast";
import type { HostHealthView } from "@/generated/HostHealthView";
import { useCommandMutation } from "@/lib/commands";
import { toUserMessage } from "@/lib/errors";
import { HEALTH_QUERIES, REFRESH_HOST_HEALTH, REFRESH_RATE_LIMITED } from "../contract";

/**
 * "Check now": asks the engine to probe again (REQ-OPS-013). `refresh` is the mutation, whose
 * `error` the Host health page shows; `checkNow` runs it and toasts the success. With
 * `reportErrors`, a refusal or failure is toasted too, for a place with no room for the error
 * (the health panel in the top bar).
 */
export function useRefreshHealth(reportErrors = false) {
  const toast = useToast();
  const refresh = useCommandMutation<HostHealthView>(REFRESH_HOST_HEALTH, {
    invalidates: HEALTH_QUERIES,
  });
  const checkNow = () =>
    refresh.mutate(
      {},
      {
        onSuccess: () => toast.show({ tone: "info", title: "Checks run again" }),
        onError: (error) => {
          if (!reportErrors) return;
          const limited = error.gateReasons.some((gate) => gate.code === REFRESH_RATE_LIMITED);
          toast.show({
            tone: limited ? "info" : "danger",
            title: limited ? "Checked less than a minute ago" : "Not checked again",
            description: toUserMessage(error),
          });
        },
      },
    );
  return { refresh, checkNow };
}
