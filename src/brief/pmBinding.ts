import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { OrchestrationV2AppThread, ScopedThreadRef } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import type { DraftId } from "~/composerDraftStore";
import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "~/hooks/useLocalStorage";
import { isBriefSource } from "../native/briefSource";
import { copyKey } from "../portfolio/preferences";

const binding = Schema.NullOr(
  Schema.Struct({
    id: Schema.String,
    worktree: Schema.NullOr(Schema.String),
    externalCheckIns: Schema.optional(Schema.Boolean),
  }),
);
export type PMBinding = typeof binding.Type;

const pending = Schema.NullOr(Schema.String);
const pendingKey = (key: string) => "t3cockpit:pm-draft:v1:" + key;
const savedKey = (key: string) => "t3cockpit:pm:v1:" + key;

function projectKey(details: EnvironmentProject) {
  return copyKey({ ref: scopeProjectRef(details.environmentId, details.id), details });
}

export function usePMBinding(key: string) {
  const [saved, setSaved] = useLocalStorage(savedKey(key), null, binding);
  function choosePM(choice: PMBinding) {
    writeLocalStorageValue(pendingKey(key), null, null, pending);
    setSaved(choice);
  }
  return { saved, setSaved, choosePM };
}

// Keep only the latest PM draft for this checkout. T3 can reuse a cleared draft
// for an ordinary thread, and a failed launch can retry with a new thread ID.
export function preparePMDraft(project: EnvironmentProject, draftId: DraftId, pm: boolean) {
  const key = pendingKey(projectKey(project));
  if (pm || readLocalStorageValue(key, null, pending) === draftId) {
    writeLocalStorageValue(key, pm ? draftId : null, null, pending);
  }
}

export function assignSentPM(
  project: EnvironmentProject,
  draftId: DraftId,
  sent: ScopedThreadRef,
  thread: OrchestrationV2AppThread,
) {
  const key = projectKey(project);
  if (
    readLocalStorageValue(pendingKey(key), null, pending) !== draftId ||
    sent.environmentId !== project.environmentId ||
    sent.threadId !== thread.id ||
    thread.projectId !== project.id ||
    !isBriefSource(thread)
  )
    return;
  writeLocalStorageValue(pendingKey(key), null, null, pending);
  writeLocalStorageValue(
    savedKey(key),
    { id: thread.id, worktree: thread.worktreePath },
    null,
    binding,
  );
}
