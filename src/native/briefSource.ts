import {
  isListedThreadLineage,
  type OrchestrationV2AppThread,
  type OrchestrationV2ThreadShell,
} from "@t3tools/contracts";

// A pin, title or matching repository never grants a thread a PM role.
export function isBriefSource(thread: OrchestrationV2AppThread | OrchestrationV2ThreadShell) {
  return (
    isListedThreadLineage(thread.lineage) &&
    thread.lineage.rootThreadId === thread.id &&
    thread.lineage.parentThreadId === null &&
    thread.lineage.relationshipToParent === null &&
    !thread.forkedFrom &&
    !thread.workflowRun &&
    // linkOrigin also appears on top-level PM launches. Only delegation makes one a child.
    !thread.delegatedFrom &&
    !thread.handoff &&
    thread.archivedAt == null &&
    thread.deletedAt == null &&
    thread.settledOverride !== "settled"
  );
}
