import { copyKey } from "./preferences";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { Link } from "@tanstack/react-router";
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
  MailCheckIcon,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { toastManager } from "~/components/ui/toast";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useUiStateStore } from "~/uiStateStore";
import { useNowMinute } from "~/hooks/useNowMinute";
import { formatRelativeTimeLabel } from "~/timestampFormat";
import { buildThreadRouteParams } from "~/threadRoutes";
import { InlineQuestion, QuestionPreview } from "../work/InlineQuestion";
import { inboxItems, type Item } from "./inboxItems";
import { InboxDrafts, useInboxDrafts } from "./ProjectDrafts";
import type { Inventory } from "./projects";

function MarkAllRead({ rows }: { rows: readonly Item[] }) {
  const gt = useGT();
  const [busy, setBusy] = useState(false);
  const visit = useAtomCommand(threadEnvironment.visit, { reportFailure: false });

  async function markAllRead() {
    setBusy(true);
    // Use the displayed completions, so a reply arriving during the batch stays unread.
    const results = await Promise.all(
      rows.map(async ({ kind, target }) => {
        if (kind !== "unread" || !("thread" in target) || !target.thread.unread) return;
        const { ref, unread } = target.thread;
        if (unread.local) {
          useUiStateStore.getState().markThreadVisited(scopedThreadKey(ref), unread.completedAt);
          return;
        }
        return visit({
          environmentId: ref.environmentId,
          input: { threadId: ref.threadId, visitedAt: unread.completedAt },
        });
      }),
    );
    setBusy(false);
    if (results.some((result) => result?._tag === "Failure")) {
      toastManager.add({ type: "error", title: gt`Could not mark all replies as read` });
    }
  }

  return (
    <Button size="compact" variant="outline" disabled={busy} onClick={() => void markAllRead()}>
      <MailCheckIcon aria-hidden />
      <T>Mark all as read</T>
    </Button>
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
  const drafts = useInboxDrafts(inventory);
  const count = items.length + drafts.count;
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
        {inventory.ready && <Badge variant="secondary">{count}</Badge>}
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
        !count &&
        !missing.length && (
          <div
            className="flex flex-col items-center gap-2 py-16 text-center text-sm text-muted-foreground"
            role="status"
          >
            <InboxIcon className="size-7" />
            <T>No pending items, unread replies or drafts in connected projects.</T>
          </div>
        )}
      {[
        { title: gt`Needs attention`, rows: attention },
        { title: gt`Unread replies`, rows: unread },
      ].map(
        ({ title, rows }) =>
          rows.length > 0 && (
            <section key={title} className="mt-6">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-medium">
                  {title} <span className="ml-1 text-xs text-muted-foreground">{rows.length}</span>
                </h2>
                {rows === unread && <MarkAllRead rows={rows} />}
              </div>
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
      <InboxDrafts drafts={drafts} />
    </>
  );
}
