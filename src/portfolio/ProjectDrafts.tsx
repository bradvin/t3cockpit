import { Link } from "@tanstack/react-router";
import { scopedProjectKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef } from "@t3tools/contracts";
import { T } from "gt-react";
import { ChevronRightIcon, SquarePenIcon } from "lucide-react";
import {
  draftTerminalLabel,
  useDraftPreview,
  useDraftTerminalLabels,
  useSidebarDrafts,
} from "~/components/sidebar/SidebarDraftBlock";
import { useShallow } from "zustand/react/shallow";
import {
  composerDraftHasUserContent,
  useComposerDraftStore,
  type DraftId,
} from "~/composerDraftStore";
import { buildDraftThreadRouteParams, buildThreadRouteParams } from "~/threadRoutes";
import type { DraftThread, Inventory, Project } from "./projects";

type DraftTarget =
  | {
      draftId: DraftId;
      labels: ReadonlyMap<string, string>;
      projects?: ReadonlyMap<string, Project>;
    }
  | { thread: DraftThread; project: Project };

function DraftRow(target: DraftTarget) {
  const key = "draftId" in target ? target.draftId : scopedThreadKey(target.thread.ref);
  const session = useComposerDraftStore((store) => store.draftThreadsByThreadKey[key]);
  const composer = useComposerDraftStore((store) => store.draftsByThreadKey[key] ?? null);
  const preview = useDraftPreview({
    composer,
    terminalLabel:
      session && "labels" in target ? draftTerminalLabel(session, target.labels) : null,
  });
  if ("draftId" in target && !session) return null;
  const project =
    "thread" in target
      ? target.project
      : session && target.projects?.get(scopedProjectKey(session));
  const branch = "thread" in target ? target.thread.branch : session?.branch;
  const context = [project?.details.title, project?.machine.label, branch]
    .filter(Boolean)
    .join(" · ");
  const route =
    "draftId" in target
      ? { to: "/draft/$draftId" as const, params: buildDraftThreadRouteParams(target.draftId) }
      : {
          to: "/$environmentId/$threadId" as const,
          params: buildThreadRouteParams(target.thread.ref),
        };
  return (
    <li>
      <Link
        {...route}
        className="flex min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <SquarePenIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          {project && <div className="truncate text-xs text-muted-foreground">{context}</div>}
          {"thread" in target && (
            <div className="mt-1 truncate font-medium">{target.thread.title}</div>
          )}
          <div
            dir="auto"
            className={
              "thread" in target
                ? "mt-1 truncate text-xs text-muted-foreground"
                : "truncate font-medium"
            }
          >
            {preview}
          </div>
          {!project && branch && (
            <div className="truncate text-xs text-muted-foreground">{branch}</div>
          )}
        </div>
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

export function useInboxDrafts(inventory: Inventory) {
  const projects = new Map<string, Project>();
  for (const project of inventory.projects) {
    if (project.machine.state !== "live" || project.machine.canReadBriefs === false) continue;
    projects.set(scopedProjectKey(project.ref), project);
  }
  const labels = useDraftTerminalLabels();
  const { draftIds } = useSidebarDrafts(new Set(projects.keys()), null, labels);
  // Look up replies by their exact scoped key. T3's getComposerDraft also falls
  // back to new-thread sessions, which would double count a draft during promotion.
  const keys = useComposerDraftStore(
    useShallow((store) =>
      Object.keys(store.draftsByThreadKey).filter(
        (key) =>
          !store.draftThreadsByThreadKey[key] &&
          composerDraftHasUserContent(store.draftsByThreadKey[key]),
      ),
    ),
  );
  const wanted = new Set(keys);
  const replies = [];
  if (wanted.size) {
    for (const thread of inventory.draftTargets ?? []) {
      const key = scopedThreadKey(thread.ref);
      if (!wanted.has(key) || thread.project.environmentId !== thread.ref.environmentId) continue;
      const project = projects.get(scopedProjectKey(thread.project));
      if (project) replies.push({ key, project, thread });
    }
  }
  return { count: draftIds.length + replies.length, draftIds, labels, projects, replies };
}

export function InboxDrafts({ drafts }: { drafts: ReturnType<typeof useInboxDrafts> }) {
  const { count, draftIds, labels, projects, replies } = drafts;
  if (!count) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-medium">
        <T>Drafts</T> <span className="ml-1 text-xs text-muted-foreground">{count}</span>
      </h2>
      <ul className="divide-y border-y">
        {draftIds.map((draftId) => (
          <DraftRow key={draftId} draftId={draftId} labels={labels} projects={projects} />
        ))}
        {replies.map(({ key, thread, project }) => (
          <DraftRow key={key} thread={thread} project={project} />
        ))}
      </ul>
    </section>
  );
}

export function ProjectDrafts({ project }: { project: ScopedProjectRef }) {
  const labels = useDraftTerminalLabels();
  const { draftIds } = useSidebarDrafts(new Set([scopedProjectKey(project)]), null, labels);
  if (!draftIds.length) return null;
  return (
    <section>
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <T>Draft threads</T>
        <span className="text-xs font-normal text-muted-foreground">{draftIds.length}</span>
      </h2>
      <ul className="mt-2 divide-y border-y">
        {draftIds.map((draftId) => (
          <DraftRow key={draftId} draftId={draftId} labels={labels} />
        ))}
      </ul>
    </section>
  );
}
