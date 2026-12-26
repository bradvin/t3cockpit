import { copyKey } from "./preferences";
import { Link } from "@tanstack/react-router";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import {
  CircleAlertIcon,
  ChevronRightIcon,
  FolderIcon,
  InboxIcon,
  MessageCircleQuestionIcon,
  ShieldCheckIcon,
  WorkflowIcon,
  MailIcon,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { workflowInboxRows } from "~/components/workflows/workflowInbox.logic";
import { useNowMinute } from "~/hooks/useNowMinute";
import { formatRelativeTimeLabel } from "~/timestampFormat";
import { buildThreadRouteParams } from "~/threadRoutes";
import { workflowProject } from "../work/scope";
import { InlineQuestion, QuestionPreview } from "../work/InlineQuestion";
import type { Conversation, Inventory, Project } from "./projects";

type Item = {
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

function InboxRow({ item }: { item: Item }) {
  const gt = useGT();
  const m = useMessages();
  const minute = useNowMinute();
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const { target, kind } = item;
  const labels = {
    input: gt`Needs input`,
    approval: gt`Approval required`,
    failed: gt`Failed`,
    workflow: gt`Workflow question`,
    paused: gt`Paused`,
    unread: gt`Unread`,
  };
  const Icon = {
    input: MessageCircleQuestionIcon,
    approval: ShieldCheckIcon,
    failed: CircleAlertIcon,
    workflow: WorkflowIcon,
    paused: WorkflowIcon,
    unread: MailIcon,
  }[kind];
  const canAnswer =
    kind === "input" &&
    "thread" in target &&
    target.thread.directQuestion &&
    target.project.machine.canOperate;
  const row = (
    <>
      <Icon
        aria-hidden
        className={
          "mt-0.5 size-4 shrink-0 " +
          (kind === "failed"
            ? "text-destructive"
            : kind === "unread"
              ? "text-info-foreground"
              : "text-warning-foreground")
        }
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-xs text-muted-foreground">
            {item.context}
          </span>
          <time dateTime={item.time} className="shrink-0 text-xs text-muted-foreground">
            {formatRelativeTimeLabel(item.time, Date.parse(minute + ":00.000Z"), m)}
          </time>
        </div>
        <div className="mt-1 text-sm font-medium [overflow-wrap:anywhere]">{item.title}</div>
        {canAnswer && "thread" in target
          ? !expanded && <QuestionPreview project={target.project} thread={target.thread} />
          : item.preview && (
              <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                {item.preview}
              </div>
            )}
        <div
          className={canAnswer ? "mt-2 flex min-h-8 max-sm:min-h-11 items-center pr-24" : "mt-2"}
        >
          <Badge variant={kind === "failed" ? "error" : kind === "unread" ? "info" : "warning"}>
            {labels[kind]}
          </Badge>
        </div>
      </div>
      {!canAnswer && (
        <ChevronRightIcon
          className="size-4 shrink-0 self-center text-muted-foreground"
          aria-hidden
        />
      )}
    </>
  );
  const cls =
    "flex min-w-0 flex-1 items-start gap-3 rounded-lg p-3 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
  return (
    <li className="py-1">
      <div className="relative">
        {"thread" in target ? (
          <Link
            className={cls}
            to="/$environmentId/$threadId"
            params={buildThreadRouteParams(target.thread.ref)}
          >
            {row}
          </Link>
        ) : (
          <Link
            className={cls}
            to="/workflows"
            search={{ env: target.environmentId, run: target.run }}
          >
            {row}
          </Link>
        )}
        {canAnswer && "thread" in target && (
          <button
            type="button"
            className="absolute right-3 bottom-3 flex min-h-8 max-sm:min-h-11 items-center rounded-md border dark:border-foreground/25 bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
            aria-expanded={!!expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <T>Close</T> : <T>Answer</T>}
          </button>
        )}
      </div>
      {canAnswer && expanded !== null && "thread" in target && (
        <div hidden={!expanded}>
          <InlineQuestion project={target.project} thread={target.thread} />
        </div>
      )}
    </li>
  );
}

export function InboxFeed({ inventory }: { inventory: Inventory }) {
  const items = inboxItems(inventory);
  const attention = items.filter((i) => i.kind !== "unread");
  const unread = items.slice(attention.length);
  const gt = useGT();
  const missing = (inventory.workflows ?? []).filter(
    ({ result }) => result._tag !== "Success" || result.value.unlisted,
  );
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight">
          <T>Inbox</T>
        </h1>
        {inventory.ready && <Badge variant="secondary">{items.length}</Badge>}
        <Link
          to="/cockpit"
          search={{ list: true }}
          className="ml-auto flex items-center gap-1.5 rounded-md border dark:border-foreground/25 px-3 py-2 text-sm hover:bg-accent max-sm:min-h-11"
        >
          <FolderIcon className="size-4" />
          <T>Projects</T>
        </Link>
      </div>
      {missing.map(({ environmentId, result }) => (
        <p role="status" key={environmentId} className="mt-3 text-xs text-muted-foreground">
          <Link className="underline" to="/workflows" search={{ env: environmentId }}>
            {inventory.machines.get(environmentId)?.label}
          </Link>
          {" · "}
          {result._tag === "Initial" ? (
            <T>Checking workflows…</T>
          ) : (
            <T>Workflow results may be incomplete.</T>
          )}
        </p>
      ))}
      {inventory.ready &&
        inventory.projects.some((p) => p.machine.state === "live") &&
        !items.length &&
        !missing.length && (
          <div
            className="flex flex-col items-center gap-2 py-16 text-center text-sm text-muted-foreground"
            role="status"
          >
            <InboxIcon className="size-7" />
            <T>No pending items or unread replies in connected projects.</T>
          </div>
        )}
      {[
        { title: gt`Needs attention`, rows: attention },
        { title: gt`Unread replies`, rows: unread },
      ].map(
        ({ title, rows }) =>
          rows.length > 0 && (
            <section key={title} className="mt-6">
              <h2 className="mb-2 text-sm font-medium">
                {title} <span className="ml-1 text-xs text-muted-foreground">{rows.length}</span>
              </h2>
              <ul className="divide-y border-y">
                {rows.map((item) => (
                  <InboxRow
                    key={
                      "thread" in item.target
                        ? JSON.stringify([
                            item.key,
                            copyKey(item.target.project),
                            item.target.thread.directQuestion,
                          ])
                        : item.key
                    }
                    item={item}
                  />
                ))}
              </ul>
            </section>
          ),
      )}
    </>
  );
}
