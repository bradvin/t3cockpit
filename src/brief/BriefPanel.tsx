import { useLocalStorage } from "~/hooks/useLocalStorage";
import * as Schema from "effect/Schema";
import { copyKey } from "../portfolio/preferences";
import { PMActions, DraftButton, actionClass } from "../work/Actions";
import type { Project, Conversation } from "../portfolio/projects";
import { Link } from "@tanstack/react-router";

import * as Option from "effect/Option";
import { T, useGT } from "gt-react";
import { ArrowUpRightIcon, ChevronDownIcon, EllipsisIcon } from "lucide-react";
import { useState } from "react";
import { serverEnvironment } from "~/state/server";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { useEnvironmentThread } from "~/state/threads";
import { buildThreadRouteParams } from "~/threadRoutes";
import { isPMCheckIn, NextPMCheckIn, useThreadSchedules } from "./ThreadSchedules";
import { readBrief, type Brief, type Field } from "./brief";
import { Popover, PopoverTrigger, PopoverPopup, PopoverClose } from "~/components/ui/popover";
import { Button, InlineButton } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Status } from "../portfolio/ProjectRows";

function BriefRows({ brief }: { brief: Brief }) {
  const gt = useGT();
  const labels: Record<Field, string> = { goal: gt`Goal`, next: gt`Next`, watch: gt`Watch` };
  if (!brief.next && !brief.goal && !brief.watch)
    return (
      <p className="text-muted-foreground">
        <T>No recent update from this PM.</T>
      </p>
    );
  return (
    <dl className="space-y-3">
      {(["next", "goal", "watch"] as const).map((name) => {
        const field = brief[name];
        if (!field) return null;
        return (
          <div key={name} className="grid grid-cols-[4rem_1fr] gap-2">
            <dt className="font-medium">{labels[name]}</dt>
            <dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{field}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function SavedPMBrief({
  brief,
  project,
  source,
  ignoreProjectFiles,
  hideCheckInSetup,
}: {
  brief: Brief;
  project: Project;
  source: Conversation;
  ignoreProjectFiles: boolean;
  hideCheckInSetup: boolean;
}) {
  const { query, tasks } = useThreadSchedules(project.ref, source.ref.threadId);
  const runNow = useOrchestrationCommand(serverEnvironment.runScheduledTaskNow, {
    reportFailure: false,
  });
  // Live streams stay pending between updates, even after the initial snapshot.
  const checkIns = query.isSuccess ? tasks?.filter(isPMCheckIn) : undefined;
  return (
    <>
      {checkIns && checkIns.length > 0 && (
        <NextPMCheckIn
          project={project.ref}
          checkIns={checkIns}
          runNow={
            project.machine.canOperate
              ? async (request) => {
                  const result = await runNow(request);
                  return (
                    result._tag === "Success" && result.value.task.lastRunStatus === "succeeded"
                  );
                }
              : undefined
          }
        />
      )}
      <BriefRows brief={brief} />
      {project.machine.canOperate && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <PMActions
            project={project}
            source={source}
            showFiles={!ignoreProjectFiles}
            showCheckIns={!hideCheckInSetup && checkIns?.length === 0}
          />
        </div>
      )}
    </>
  );
}

function Unavailable() {
  return (
    <p role="status" className="pt-3 text-muted-foreground">
      <T>Brief unavailable. Choose another thread.</T>
    </p>
  );
}

const binding = Schema.NullOr(
  Schema.Struct({
    id: Schema.String,
    worktree: Schema.NullOr(Schema.String),
    externalCheckIns: Schema.optional(Schema.Boolean),
  }),
);
export function useProjectBrief(checkout: Project, threads: readonly Conversation[]) {
  const project = checkout.ref;
  const [saved, setSaved] = useLocalStorage("t3cockpit:pm:v1:" + copyKey(checkout), null, binding);
  const [preview, setChoice] = useState<typeof binding.Type | undefined>();
  const choice = preview === undefined ? saved : preview;
  const candidates = !checkout.machine.canReadBriefs
    ? []
    : threads.filter((t) => t.briefSource && t.ref.environmentId === project.environmentId);
  const source =
    choice &&
    candidates.find(
      (t) => t.ref.threadId === choice.id && t.briefSource?.worktree === choice.worktree,
    );
  const state = useEnvironmentThread(project.environmentId, source?.ref.threadId ?? null);
  const unavailable = Option.isSome(state.error) || state.status === "deleted";
  const brief =
    !source || unavailable
      ? null
      : state.status === "live" && Option.isSome(state.data)
        ? readBrief(project, source, state.data.value)
        : undefined;
  return { checkout, candidates, source, brief, choice, saved, preview, setChoice, setSaved };
}

export function BriefPanel({ selection }: { selection: ReturnType<typeof useProjectBrief> }) {
  const gt = useGT();
  const { checkout, candidates, source, brief, choice, saved, preview, setChoice, setSaved } =
    selection;
  const [ignoreProjectFiles, setIgnoreProjectFiles] = useLocalStorage(
    "t3cockpit:ignore-project-files:v1:" + copyKey(checkout),
    false,
    Schema.Boolean,
  );
  const isSaved =
    source && source.ref.threadId === saved?.id && source.briefSource?.worktree === saved?.worktree;
  if (!checkout.machine.canReadBriefs) return <DraftButton pm project={checkout} primary />;
  const configured = saved && preview === undefined;
  const titles = new Set<string>();
  const duplicates = new Set<string>();
  for (const { title } of candidates) {
    if (titles.has(title)) duplicates.add(title);
    titles.add(title);
  }
  return (
    <section className="space-y-3 text-sm" aria-label={gt`PM brief`}>
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="shrink-0 font-semibold">
              {configured ? <T>Project manager</T> : <T>PM brief preview</T>}
            </h2>
            {source && brief && (
              <InlineButton
                tone="muted"
                touchTarget="padded"
                className="min-w-0 shrink underline decoration-muted-foreground/50 hover:decoration-current"
                render={
                  <Link
                    to="/$environmentId/$threadId"
                    params={buildThreadRouteParams(source.ref)}
                  />
                }
              >
                <span className="truncate">{source.title}</span>
                <ArrowUpRightIcon aria-hidden className="size-3.5 shrink-0" />
              </InlineButton>
            )}
          </div>
          {configured && source && <Status state={source.status} />}
        </div>
        {saved && (
          <Popover>
            <PopoverTrigger
              aria-label={gt`PM settings`}
              render={<Button variant="ghost" size="icon" className="max-sm:size-11" />}
            >
              <EllipsisIcon className="size-4" />
            </PopoverTrigger>
            <PopoverPopup align="end" padding="compact" width="sm">
              <p className="py-2 text-xs text-muted-foreground">
                <T>Saved on this device</T>
              </p>
              <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={ignoreProjectFiles} onCheckedChange={setIgnoreProjectFiles} />
                <T>Ignore project files</T>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={saved.externalCheckIns ?? false}
                  onCheckedChange={(externalCheckIns) => setSaved({ ...saved, externalCheckIns })}
                />
                <T>Hide check-in setup button</T>
              </label>
              <p className="mt-2 mb-3 text-xs text-muted-foreground">
                <T>
                  These settings hide setup buttons. Both actions stay in Ask PM. Files and
                  schedules are unchanged.
                </T>
              </p>
              <div className="flex flex-wrap gap-2">
                {candidates.length > 0 && (
                  <PopoverClose
                    render={<Button size="compact" variant="outline" />}
                    onClick={() => setChoice(null)}
                  >
                    <T>Change PM</T>
                  </PopoverClose>
                )}
                <DraftButton pm project={checkout} />
                <button
                  className={actionClass}
                  type="button"
                  onClick={() => {
                    setSaved(null);
                    setChoice(undefined);
                  }}
                >
                  <T>Forget PM</T>
                </button>
              </div>
            </PopoverPopup>
          </Popover>
        )}
      </div>
      {!configured && candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 max-w-full grow basis-44 sm:max-w-xs">
            <select
              className="block h-8 max-sm:h-11 w-full appearance-none truncate rounded-md border bg-background pr-7 pl-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              aria-label={gt`Brief source`}
              value={source?.ref.threadId ?? ""}
              onChange={(event) => {
                const id = event.target.value;
                const candidate = candidates.find((t) => t.ref.threadId === id);
                setChoice(
                  candidate?.briefSource ? { id, worktree: candidate.briefSource.worktree } : null,
                );
              }}
            >
              <option value="">{gt`Choose a thread`}</option>
              {candidates.map((t) => (
                <option key={t.ref.threadId} value={t.ref.threadId}>
                  {[
                    t.title,
                    t.briefSource?.worktree,
                    duplicates.has(t.title) ? t.ref.threadId : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-2 size-3 -translate-y-1/2 text-muted-foreground"
            />
          </div>
          {source && <Status state={source.status} />}
        </div>
      )}
      {saved && preview !== undefined && (
        <button
          type="button"
          className="text-xs underline max-sm:min-h-11"
          onClick={() => setChoice(undefined)}
        >
          <T>Back to saved PM</T>
        </button>
      )}
      {source && brief && isSaved ? (
        <SavedPMBrief
          key={source.ref.threadId}
          brief={brief}
          project={checkout}
          source={source}
          ignoreProjectFiles={ignoreProjectFiles}
          hideCheckInSetup={saved?.externalCheckIns ?? false}
        />
      ) : source && brief ? (
        <>
          <BriefRows brief={brief} />
          <button
            type="button"
            className={actionClass}
            onClick={() => {
              if (choice) {
                setSaved(choice);
                setChoice(undefined);
              }
            }}
          >
            <T>Use as my PM</T>
          </button>
        </>
      ) : choice ? (
        brief === undefined ? (
          <p role="status" className="text-muted-foreground">
            <T>Loading brief…</T>
          </p>
        ) : (
          <Unavailable />
        )
      ) : (
        <p className="text-muted-foreground">
          {candidates.length ? (
            <T>Choose a thread to preview its brief or save it as your PM.</T>
          ) : (
            <T>No open top-level threads to preview.</T>
          )}
        </p>
      )}
      {!saved && <DraftButton pm project={checkout} primary={!source} />}
    </section>
  );
}
