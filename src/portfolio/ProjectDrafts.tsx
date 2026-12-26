import { Link } from "@tanstack/react-router";
import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef } from "@t3tools/contracts";
import { T } from "gt-react";
import { ChevronRightIcon, SquarePenIcon } from "lucide-react";
import {
  draftTerminalLabel,
  useDraftPreview,
  useDraftTerminalLabels,
  useSidebarDrafts,
} from "~/components/sidebar/SidebarDraftBlock";
import { useComposerDraftStore, type DraftId } from "~/composerDraftStore";
import { buildDraftThreadRouteParams } from "~/threadRoutes";

function DraftRow({ draftId, labels }: { draftId: DraftId; labels: ReadonlyMap<string, string> }) {
  const session = useComposerDraftStore((store) => store.draftThreadsByThreadKey[draftId]);
  const composer = useComposerDraftStore((store) => store.draftsByThreadKey[draftId] ?? null);
  const preview = useDraftPreview({
    composer,
    terminalLabel: session ? draftTerminalLabel(session, labels) : null,
  });
  if (!session) return null;
  return (
    <li>
      <Link
        to="/draft/$draftId"
        params={buildDraftThreadRouteParams(draftId)}
        className="flex min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <SquarePenIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <div dir="auto" className="truncate font-medium">
            {preview}
          </div>
          {session.branch && (
            <div className="truncate text-xs text-muted-foreground">{session.branch}</div>
          )}
        </div>
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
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
