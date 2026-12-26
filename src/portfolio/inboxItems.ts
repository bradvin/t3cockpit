import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts";
import { workflowInboxRows } from "~/components/workflows/workflowInbox.logic";
import { workflowProject } from "../work/scope";
import type { Conversation, Inventory, Project } from "./projects";

export type Item = {
  key: string;
  title: string;
  context: string;
  preview?: string | undefined;
  time: string;
  kind: "input" | "approval" | "failed" | "unread" | "workflow" | "paused";
  target:
    | { thread: Conversation; project: Project }
    | { environmentId: EnvironmentId; run: string };
};

export function inboxItems(inventory: Inventory) {
  const items: Item[] = [];
  const projects = new Map<string, Project>();
  for (const project of inventory.projects) {
    if (project.machine.state !== "live" || project.machine.canReadBriefs === false) continue;
    const { environmentId, projectId } = project.ref;
    projects.set(JSON.stringify([environmentId, projectId]), project);
    for (const thread of project.threads) {
      const kind = thread.status === "completed" && thread.unread ? "unread" : thread.status;
      if (kind !== "input" && kind !== "approval" && kind !== "failed" && kind !== "unread")
        continue;
      items.push({
        key: "thread:" + scopedThreadKey(thread.ref),
        title: thread.title,
        kind,
        context: [project.details.title, project.machine.label, thread.branch]
          .filter(Boolean)
          .join(" · "),
        preview: thread.preview,
        time: thread.updatedAt,
        target: { thread, project },
      });
    }
  }
  for (const { environmentId, result } of inventory.workflows ?? []) {
    const machine = inventory.machines.get(environmentId);
    if (machine?.state !== "live" || result._tag !== "Success") continue;
    const pending = new Set<string>();
    const context = (run: (typeof result.value.runs)[number] | null) => {
      const project =
        run && projects.get(JSON.stringify([environmentId, workflowProject(run, environmentId)]));
      return [project?.details.title, machine.label, run?.workflow].filter(Boolean).join(" · ");
    };
    for (const row of workflowInboxRows(result.value)) {
      if (!row.ask) continue;
      pending.add(row.runId);
      items.push({
        key: JSON.stringify([environmentId, "ask", row.key]),
        kind: "workflow",
        title: row.ask.view.title,
        context: context(row.run),
        time: row.ask.question.askedAt,
        target: { environmentId, run: row.runId },
      });
    }
    for (const run of result.value.runs) {
      if (run.status !== "paused" || pending.has(run.runId)) continue;
      items.push({
        key: JSON.stringify([environmentId, "paused", run.runId]),
        kind: "paused",
        title: run.title || run.workflow,
        context: context(run),
        time: run.updatedAt,
        target: { environmentId, run: run.runId },
      });
    }
  }
  const rank = { input: 0, approval: 0, workflow: 0, paused: 1, failed: 1, unread: 2 };
  return items.sort(
    (a, b) =>
      rank[a.kind] - rank[b.kind] || b.time.localeCompare(a.time) || a.key.localeCompare(b.key),
  );
}
