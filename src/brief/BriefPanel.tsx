import { useLocalStorage } from "~/hooks/useLocalStorage";
import * as Schema from "effect/Schema";
import { copyKey } from "../portfolio/preferences";
import { PMActions, actionClass } from "../work/Actions";
import type { Project } from "../portfolio/projects";
import { Link } from "@tanstack/react-router";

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
    <dl className="mt-2 mb-4 divide-y border-b">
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

function SelectedBrief({
  checkout,
  source,
  saved,
  save,
}: {
  checkout: Project;
  source: Conversation;
  saved: boolean;
  save: () => void;
}) {
  const project = checkout.ref;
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
      {!saved && (
        <button type="button" className={actionClass + " mr-2"} onClick={save}>
          <T>Use as my PM</T>
        </button>
      )}

      <Link
        to="/$environmentId/$threadId"
        params={buildThreadRouteParams(source.ref)}
        className={actionClass}
      >
        <T>Open conversation</T>
        <ArrowUpRightIcon aria-hidden className="size-3.5" />
      </Link>
      {saved && <PMActions project={checkout} source={source} />}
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

const binding = Schema.NullOr(
  Schema.Struct({ id: Schema.String, worktree: Schema.NullOr(Schema.String) }),
);
export function BriefPanel({
  checkout,
  threads,
}: {
  checkout: Project;
  threads: readonly Conversation[];
}) {
  const gt = useGT();
  const project = checkout.ref;
  const [saved, setSaved] = useLocalStorage("t3cockpit:pm:v1:" + copyKey(checkout), null, binding);
  const [preview, setChoice] = useState<typeof binding.Type | undefined>();
  const choice = preview === undefined ? saved : preview;
  const candidates = threads.filter(
    (t) => t.briefSource && t.ref.environmentId === project.environmentId,
  );
  const source =
    choice &&
    candidates.find(
      (t) => t.ref.threadId === choice.id && t.briefSource?.worktree === choice.worktree,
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
        <h2 className="font-medium">{saved ? <T>Project manager</T> : <T>PM brief preview</T>}</h2>
        {candidates.length > 0 && (
          <div className="relative w-full sm:w-64">
            <select
              className="h-8 max-sm:h-11 w-full appearance-none truncate rounded-md border bg-background pr-7 pl-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
        )}
      </div>
      {saved && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <T>Saved on this device</T>
          {preview !== undefined && (
            <button
              type="button"
              className="underline max-sm:min-h-11 max-sm:px-1"
              onClick={() => setChoice(undefined)}
            >
              <T>Back to saved PM</T>
            </button>
          )}
          <button
            type="button"
            className="underline max-sm:min-h-11 max-sm:px-1"
            onClick={() => {
              setSaved(null);
              setChoice(undefined);
            }}
          >
            <T>Forget PM</T>
          </button>
        </div>
      )}
      {source ? (
        <SelectedBrief
          key={source.ref.threadId}
          checkout={checkout}
          source={source}
          saved={
            source.ref.threadId === saved?.id && source.briefSource?.worktree === saved?.worktree
          }
          save={() => {
            if (choice) {
              setSaved(choice);
              setChoice(undefined);
            }
          }}
        />
      ) : choice ? (
        <Unavailable />
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {candidates.length ? (
            <T>
              Choose a top-level thread to preview its brief or save it as your PM on this device.
            </T>
          ) : (
            <T>No open top-level threads to preview.</T>
          )}
        </p>
      )}
    </section>
  );
}
