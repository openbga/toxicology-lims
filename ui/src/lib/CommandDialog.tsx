import { type ReactNode, useState } from "react";
import { type DefaultValues, type FieldValues, useForm, useWatch } from "react-hook-form";
import type { DialogSize } from "@/components/Dialog";
import { FormDialog } from "@/components/FormDialog";
import { asksSelfApproval, SelfApprovalConfirm } from "@/components/SelfApprovalConfirm";
import { useToast } from "@/components/Toast";
import type { CommandName } from "@/generated/CommandName";
import { useCommandMutation } from "@/lib/commands";
import type { FieldPaths } from "@/lib/errors";
import { useIsSignedInUser } from "@/lib/person";

interface CommandDialogProps<Values extends FieldValues, Input, Result> {
  title: string;
  submitLabel: string;
  /** The engine command, run with `{ input }`, and the queries it makes stale. */
  command: { name: CommandName; invalidates: readonly CommandName[] };
  defaultValues: DefaultValues<Values>;
  /**
   * The command's input. `selfApproval` is whether the person confirmed doing both steps of a
   * duty alone (ADR 0015): `false` until the engine asks for that confirmation and it is given.
   */
  toInput: (values: Values, selfApproval: boolean) => Input;
  /** The notice once the engine has recorded the action, or how to word it from the result. */
  successTitle: string | ((values: Values, result: Result) => string);
  /** The title over the engine's refusal; "Not recorded" by default. */
  errorTitle?: string;
  onDone?: (result: Result) => void;
  onClose: () => void;
  /** Where engine field errors land when the input's shape differs from the form's. */
  fieldPaths?: FieldPaths;
  /** See `Form`: no support reference for field errors the user fixes on their fields. */
  isFieldErrorUserFixable?: boolean;
  /**
   * `wide` for long forms grouped in `FieldSection`s, or how to choose from the values when
   * only some choices make the form long.
   */
  size?: DialogSize | ((values: Values) => DialogSize);
  /**
   * The account that wrote what the dialog approves. When it is the signed-in person, the
   * self-approval confirmation shows from the start and submitting waits for it.
   */
  authorId?: string;
  /** Whether the values may be submitted, such as only once a correction changes something. */
  canSubmit?: (values: Values) => boolean;
  /** The fields, bound to the form by name. */
  children: ReactNode;
}

/**
 * A dialog whose form runs one engine command. Nothing is preselected; the engine validates
 * every field again and its field errors show on the matching fields; a request to confirm a
 * self-approval shows that confirmation. Mount it only while open. It lives in `lib/` rather
 * than `components/` because it calls the engine, and several features use it.
 */
export function CommandDialog<Values extends FieldValues, Input, Result = unknown>(
  props: CommandDialogProps<Values, Input, Result>,
) {
  const { title, submitLabel, command, defaultValues, toInput, successTitle, onDone, onClose } =
    props;
  const toast = useToast();
  const [selfApproval, setSelfApproval] = useState(false);
  const isAuthor = useIsSignedInUser(props.authorId);
  const run = useCommandMutation<Result, { input: Input }>(command.name, {
    invalidates: command.invalidates,
  });
  const form = useForm<Values>({ defaultValues });
  const values = useWatch({ control: form.control }) as Values;
  const size = typeof props.size === "function" ? props.size(values) : props.size;
  const submit = form.handleSubmit((values) => {
    const onSuccess = (result: Result) => {
      const notice = typeof successTitle === "string" ? successTitle : successTitle(values, result);
      toast.show({ tone: "success", title: notice });
      onDone?.(result);
      onClose();
    };
    // The flag counts only while its box is on screen: the author's, or the engine's question.
    const confirmed = selfApproval && (isAuthor || asksSelfApproval(run.error));
    run.mutate({ input: toInput(values, confirmed) }, { onSuccess });
  });
  return (
    <FormDialog
      form={form}
      title={title}
      submitLabel={submitLabel}
      errorTitle={props.errorTitle ?? "Not recorded"}
      fieldPaths={props.fieldPaths}
      isFieldErrorUserFixable={props.isFieldErrorUserFixable}
      size={size}
      isSubmitDisabled={
        (isAuthor && !selfApproval) || (props.canSubmit ? !props.canSubmit(values) : false)
      }
      // A request to confirm a self-approval is a question, shown below the fields.
      command={{ error: asksSelfApproval(run.error) ? null : run.error, isPending: run.isPending }}
      onSubmit={submit}
      onClose={onClose}
    >
      {props.children}
      <SelfApprovalConfirm
        error={run.error}
        isExpected={isAuthor}
        isConfirmed={selfApproval}
        onChange={setSelfApproval}
      />
    </FormDialog>
  );
}
