import type { AddClientLocation } from "@/generated/AddClientLocation";
import type { ClientView } from "@/generated/ClientView";
import type { CreateClient } from "@/generated/CreateClient";
import { CommandDialog } from "@/lib/CommandDialog";
import { validateDirectoryCode } from "@/lib/form";
import { CodedNameFields, trimCodedName } from "../CodedNameFields";
import { LIST_CLIENTS } from "../contract";

/** Adds a location to `client`: its code, which cannot change, and its name. */
export function AddLocationDialog({
  client,
  onClose,
}: {
  client: ClientView;
  onClose: () => void;
}) {
  return (
    <CommandDialog<CreateClient, AddClientLocation>
      title={`Add location to ${client.name}`}
      submitLabel="Add location"
      command={{ name: "add_client_location", invalidates: [LIST_CLIENTS] }}
      defaultValues={{ code: "", name: "" }}
      toInput={(values) => ({ clientId: client.id, ...trimCodedName(values) })}
      successTitle={(values) => `Location ${values.name.trim()} added`}
      errorTitle="Not saved"
      onClose={onClose}
    >
      <CodedNameFields
        validateCode={validateDirectoryCode}
        codeDescription="A short code for this location, such as MAIN. Letters, digits, dot, underscore or hyphen. It can't be changed later."
        nameDescription="The location's name as the clinic knows it, such as Main Office."
      />
    </CommandDialog>
  );
}
