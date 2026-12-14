import { useState } from "react";
import { asksSelfApproval } from "@/components/SelfApprovalConfirm";
import type { CommandName } from "@/generated/CommandName";
import { useCommandMutation } from "@/lib/commands";
import { useIsSignedInUser } from "@/lib/person";

/**
 * The command a dialog runs, and the self-approval box that goes with it: whether the signed-in
 * person wrote what is approved, whether they ticked the box, and the flag to send. The flag
 * counts only while its box is on screen: the author's, or the engine's question.
 */
export function useDialogCommand<Result, Input>(
  command: { name: CommandName; invalidates: readonly CommandName[] },
  authorId: string | undefined,
) {
  const [selfApproval, setSelfApproval] = useState(false);
  const isAuthor = useIsSignedInUser(authorId);
  const run = useCommandMutation<Result, { input: Input }>(command.name, {
    invalidates: command.invalidates,
  });
  const confirmed = selfApproval && (isAuthor || asksSelfApproval(run.error));
  return { run, isAuthor, selfApproval, setSelfApproval, confirmed };
}
