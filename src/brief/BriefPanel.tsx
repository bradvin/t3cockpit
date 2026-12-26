import { useLocalStorage } from "~/hooks/useLocalStorage";
import * as Schema from "effect/Schema";
import { copyKey } from "../portfolio/preferences";
import { PMActions, DraftButton, actionClass } from "../work/Actions";
import type { Project } from "../portfolio/projects";
import { Link } from "@tanstack/react-router";

import * as Option from "effect/Option";
import { T, useGT } from "gt-react";
import { ArrowUpRightIcon, ChevronDownIcon, EllipsisIcon } from "lucide-react";
import { useState } from "react";
import { useEnvironmentThread } from "~/state/threads";
import { buildThreadRouteParams } from "~/threadRoutes";
import type { Conversation } from "../portfolio/projects";
import { readBrief, type Brief, type Field } from "./brief";
import { Popover, PopoverTrigger, PopoverPopup } from "~/components/ui/popover";
import { Button } from "~/components/ui/button";
import { Status } from "../portfolio/ProjectRows";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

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
            <dd className="min-w-0">
              <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{field.text}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {field.earlier && (
                  <span className="text-warning-foreground">
                    <T>Earlier reply</T>
                  </span>
                )}
                <span>{gt`Turn ${{ number: field.turn }}`}</span>
                <time dateTime={field.time}>{date.format(new Date(field.time))}</time>
              </div>
            </dd>
          </div>
        );
      })}
    </dl>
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
  Schema.Struct({ id: Schema.String, worktree: Schema.NullOr(Schema.String) }),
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
  const isSaved =
    source && source.ref.threadId === saved?.id && source.briefSource?.worktree === saved?.worktree;
  if (!checkout.machine.canReadBriefs) return <DraftButton project={checkout} primary />;
  const titles = new Set<string>();
  const duplicates = new Set<string>();
  for (const { title } of candidates) {
    if (titles.has(title)) duplicates.add(title);
    titles.add(title);
  }
  return (
    <section className="space-y-3 text-sm" aria-label={gt`PM brief`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">
          {saved && preview === undefined ? <T>Project manager</T> : <T>PM brief preview</T>}
        </h2>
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
              <div className="flex flex-wrap gap-2">
                <DraftButton project={checkout} />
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
      {candidates.length > 0 && (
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
      {source && brief ? (
        <>
          <BriefRows brief={brief} />
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!isSaved && (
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
            )}
            <Button
              render={
                <Link to="/$environmentId/$threadId" params={buildThreadRouteParams(source.ref)} />
              }
              className="max-sm:min-h-11"
            >
              <T>Open conversation</T>
              <ArrowUpRightIcon aria-hidden className="size-3.5" />
            </Button>
            {isSaved && <PMActions key={source.ref.threadId} project={checkout} source={source} />}
          </div>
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
      {!saved && <DraftButton project={checkout} primary={!source} />}
    </section>
  );
}
