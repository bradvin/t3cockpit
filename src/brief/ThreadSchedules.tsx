import { Link } from "@tanstack/react-router";
import {
  scheduledTaskThreadMode,
  type EnvironmentId,
  type ScheduledTask,
  type ScheduledTaskRunNowInput,
  type ScopedProjectRef,
  type ThreadId,
} from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { ThreadDetailsControl } from "~/components/chat/ThreadDetailsControl";
import { ActivityRow } from "../portfolio/ActivityRow";
import { useState } from "react";
import { toastManager } from "~/components/ui/toast";
import { ArrowUpRightIcon, CalendarClockIcon, LoaderCircleIcon, PlayIcon } from "lucide-react";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useNowMinute } from "~/hooks/useNowMinute";
import { useClientSettings } from "~/hooks/useSettings";
import { formatDateTimeTimestamp } from "~/timestampFormat";
import { ScheduledRelativeLabel } from "~/components/settings/ScheduledRelativeLabel";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";

function Timing({ task }: { task: ScheduledTask }) {
  if (task.blockedByPolicy) return <T>Blocked by policy</T>;
  if (!task.enabled) return <T>Disabled</T>;
  if (task.schedule.type === "webhook") return <T>On webhook</T>;
  return task.nextRunAt ? (
    <>
      <T>Next run</T> <ScheduledRelativeLabel value={task.nextRunAt} />
    </>
  ) : (
    <T>No next run listed</T>
  );
}

export function AllSchedules({
  project,
  nested = false,
}: {
  project: ScopedProjectRef;
  nested?: boolean;
}) {
  return (
    <ThreadDetailsControl
      render={
        <Link to="/settings/scheduled-tasks" search={{ environmentId: project.environmentId }} />
      }
    >
      <CalendarClockIcon aria-hidden className="size-4 text-muted-foreground" />
      {nested ? <T>Open all schedules</T> : <T>Schedules</T>}
      <ArrowUpRightIcon className="ml-auto size-4 text-muted-foreground" />
    </ThreadDetailsControl>
  );
}

export function useThreadSchedules(project: ScopedProjectRef, threadId?: ThreadId) {
  const { environmentId, projectId } = project;
  const query = useEnvironmentQuery(
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
    useMessages(),
  );
  const tasks = query.data?.tasks.filter(
    (task) =>
      task.projectId === projectId && (threadId === undefined || task.threadId === threadId),
  );
  return { query, tasks };
}

export function isPMCheckIn(task: ScheduledTask) {
  return (
    task.enabled &&
    !task.blockedByPolicy &&
    scheduledTaskThreadMode(task) !== "new_thread" &&
    (task.schedule.type === "interval" || task.schedule.type === "fixed_time")
  );
}

export function NextPMCheckIn({
  project,
  checkIns,
  runNow,
}: {
  project: ScopedProjectRef;
  checkIns: readonly ScheduledTask[];
  runNow?:
    | ((request: {
        environmentId: EnvironmentId;
        input: ScheduledTaskRunNowInput;
      }) => Promise<boolean>)
    | undefined;
}) {
  const gt = useGT();
  const [sending, setSending] = useState(false);
  const minute = useNowMinute();
  const now = Date.parse(minute + ":00.000Z");
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const next = checkIns
    .filter((task) => task.nextRunAt && Date.parse(task.nextRunAt) >= now)
    .toSorted((a, b) => Date.parse(a.nextRunAt!) - Date.parse(b.nextRunAt!))[0];
  if (!next?.nextRunAt)
    return (
      <p className="text-xs text-muted-foreground">
        <T>Next check-in time unavailable</T>
      </p>
    );
  const busy = sending || next.lastRunStatus === "running";
  const label = busy ? gt`Starting check-in…` : gt`Run check-in now`;
  async function runCheckIn() {
    if (busy || !runNow || !next) return;
    setSending(true);
    try {
      const sent = await runNow({ environmentId: project.environmentId, input: { id: next.id } });
      if (sent) {
        toastManager.add({ type: "success", title: gt`Check-in sent to PM` });
        return;
      }
    } catch {
      // A lost response can leave dispatch uncertain. Never retry automatically.
    } finally {
      setSending(false);
    }
    toastManager.add({
      type: "error",
      title: gt`Could not confirm the check-in. Check Schedules before retrying.`,
    });
  }
  return (
    <div className="flex items-center gap-1">
      <SharedTooltipTrigger
        label={formatDateTimeTimestamp(next.nextRunAt, timestampFormat)}
        render={
          <Link
            to="/settings/scheduled-tasks"
            search={{ environmentId: project.environmentId, taskId: next.id }}
            className="flex w-fit items-center gap-1.5 rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:outline-ring pointer-coarse:min-h-11"
          />
        }
      >
        <CalendarClockIcon className="size-3.5 shrink-0" aria-hidden />
        <span>
          <T>Next check-in</T>{" "}
          <time dateTime={next.nextRunAt} className="underline underline-offset-2">
            <ScheduledRelativeLabel value={next.nextRunAt} />
          </time>
        </span>
      </SharedTooltipTrigger>
      {runNow && (
        <SharedTooltipTrigger
          label={label}
          render={
            <ThreadDetailsControl
              part="icon"
              size="icon-xs"
              variant="ghost"
              tone="muted"
              aria-label={label}
              disabled={busy}
              onClick={() => void runCheckIn()}
            >
              {busy ? (
                <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
              ) : (
                <PlayIcon aria-hidden className="size-3.5" />
              )}
            </ThreadDetailsControl>
          }
        />
      )}
    </div>
  );
}

// A native task can target a PM thread without being a private PM check-in.
// Keep these two sources separate. T3 owns all schedule edits and dispatch.
export function ThreadSchedules({
  project,
  threadId,
}: {
  project: ScopedProjectRef;
  threadId?: ThreadId | undefined;
}) {
  const gt = useGT();
  const { environmentId } = project;
  const { query, tasks } = useThreadSchedules(project, threadId);
  const failed = tasks?.filter((t) => t.lastRunStatus === "failed").length ?? 0;
  const blocked = tasks?.some((t) => t.blockedByPolicy);
  return (
    <section aria-label={gt`T3 schedules`}>
      <ActivityRow
        title={gt`Schedules`}
        icon={CalendarClockIcon}
        status={
          query.error ? (
            <span role="status" className="text-destructive">
              <T>Could not verify</T>
            </span>
          ) : !query.isSuccess || !tasks ? (
            <T>Checking…</T>
          ) : failed ? (
            <span className="font-medium text-destructive">{gt`${{ count: failed }} failed`}</span>
          ) : blocked ? (
            <span className="text-warning-foreground">
              <T>Blocked by policy</T>
            </span>
          ) : (
            tasks.length
          )
        }
      >
        <p className="pb-1">
          {threadId ? <T>T3 schedules for this thread</T> : <T>T3 schedules for this project</T>}
        </p>
        {query.isSuccess && !query.error && tasks && (
          <ul className="divide-y">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 max-sm:py-0"
              >
                <Link
                  to="/settings/scheduled-tasks"
                  search={{ environmentId, taskId: task.id }}
                  className="max-sm:inline-flex max-sm:min-h-11 max-sm:items-center text-foreground underline underline-offset-2 [overflow-wrap:anywhere]"
                >
                  {task.title}
                </Link>
                <span>
                  {task.lastRunStatus === "running" && <T>Dispatching · </T>}
                  {task.lastRunStatus === "failed" && (
                    <span className="font-medium text-destructive">
                      <T>Last dispatch failed · </T>
                    </span>
                  )}
                  <Timing task={task} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <AllSchedules project={project} nested />
        <p className="pb-3">
          <T>Private PM check-ins are tracked separately in the private cockpit.</T>
        </p>
      </ActivityRow>
    </section>
  );
}
