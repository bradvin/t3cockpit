import { Link } from "@tanstack/react-router";
import type { ScopedProjectRef } from "@t3tools/contracts";
import * as Option from "effect/Option";
import { T, useGT } from "gt-react";
import { ArrowUpRightIcon, ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { useEnvironmentThread } from "~/state/threads";
import { buildThreadRouteParams } from "~/threadRoutes";
import type { Conversation } from "../portfolio/projects";
import { readBrief, type Brief, type Field } from "./brief";
import { ThreadSchedules } from "./ThreadSchedules";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function BriefRows({ brief }: { brief: Brief }) {
  const gt = useGT();
  const labels: Record<Field, string> = { goal: gt`Goal`, next: gt`Next`, watch: gt`Watch` };
  return (
    <dl className="divide-y">
      {(["goal", "next", "watch"] as const).map((name) => {
        const field = brief[name];
        return (
          <div key={name} className="grid grid-cols-[4rem_1fr] gap-2 py-3">
            <dt className="font-medium">{labels[name]}</dt>
            <dd className="min-w-0">
              {field ? (
                <>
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
                </>
              ) : (
                <span className="text-muted-foreground">
                  <T>No recent update</T>
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function SelectedBrief({ project, source }: { project: ScopedProjectRef; source: Conversation }) {
  const state = useEnvironmentThread(project.environmentId, source.ref.threadId);
  if (Option.isSome(state.error) || state.status === "deleted") return <Unavailable />;
  if (state.status !== "live" || Option.isNone(state.data)) {
    return (
      <p role="status" className="py-3 text-muted-foreground">
        <T>Loading brief…</T>
      </p>
    );
  }
  const brief = readBrief(project, source, state.data.value);
  if (!brief) return <Unavailable />;
  return (
    <>
      <BriefRows brief={brief} />
      <Link
        to="/$environmentId/$threadId"
        params={buildThreadRouteParams(source.ref)}
        className="inline-flex items-center gap-1 pt-1 font-medium hover:underline"
      >
        <T>Open conversation</T>
        <ArrowUpRightIcon aria-hidden className="size-3.5" />
      </Link>
      <ThreadSchedules project={project} threadId={source.ref.threadId} />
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

export function BriefPanel({
  project,
  threads,
}: {
  project: ScopedProjectRef;
  threads: readonly Conversation[];
}) {
  const gt = useGT();
  // Kept only for this project view. A preview never changes the private PM assignment.
  const [choice, setChoice] = useState<{
    project: ScopedProjectRef;
    id: string;
    worktree: string | null;
  }>();
  const candidates = threads.filter(
    (t) => t.briefSource && t.ref.environmentId === project.environmentId,
  );
  const source =
    choice &&
    candidates.find(
      (t) =>
        t.ref.threadId === choice.id &&
        project.environmentId === choice.project.environmentId &&
        project.projectId === choice.project.projectId &&
        t.briefSource?.worktree === choice.worktree,
    );
  const titles = new Set<string>();
  const duplicates = new Set<string>();
  for (const { title } of candidates) {
    if (titles.has(title)) duplicates.add(title);
    titles.add(title);
  }
  return (
    <section className="mt-8 text-sm" aria-label={gt`PM brief`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <h2 className="font-medium">
          <T>PM brief preview</T>
        </h2>
        {candidates.length > 0 && (
          <div className="relative w-full sm:w-64">
            <select
              className="h-8 w-full appearance-none truncate rounded-md border bg-background pr-7 pl-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              aria-label={gt`Brief source`}
              value={source?.ref.threadId ?? ""}
              onChange={(event) => {
                const id = event.target.value;
                const candidate = candidates.find((t) => t.ref.threadId === id);
                setChoice(
                  candidate?.briefSource
                    ? { project, id, worktree: candidate.briefSource.worktree }
                    : undefined,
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
              className="pointer-events-none absolute top-2.5 right-2 size-3 text-muted-foreground"
            />
          </div>
        )}
      </div>
      {source ? (
        <SelectedBrief key={source.ref.threadId} project={project} source={source} />
      ) : choice ? (
        <Unavailable />
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {candidates.length ? (
            <T>
              Preview recent replies from a top-level thread. PM assignments stay in the private
              cockpit.
            </T>
          ) : (
            <T>No open top-level threads to preview.</T>
          )}
        </p>
      )}
    </section>
  );
}
