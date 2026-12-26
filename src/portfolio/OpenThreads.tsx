import { Link } from "@tanstack/react-router";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { useGT } from "gt-react";
import { EllipsisIcon, GitBranchIcon, MessageSquareIcon } from "lucide-react";
import { useState } from "react";
import { ThreadRenameInput } from "~/components/sidebar/SidebarThreadRow";
import { Button } from "~/components/ui/button";
import { toastManager } from "~/components/ui/toast";
import { contextMenuSourceOf } from "~/contextMenuSource";
import { useThreadActionMenu } from "~/hooks/useThreadActionMenu";
import { readThreadShell } from "~/state/entities";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { buildThreadRouteParams } from "~/threadRoutes";
import { Status } from "./ProjectRows";
import type { Conversation, Project } from "./projects";

function ThreadRow({ thread }: { thread: Conversation }) {
  return (
    <Link
      className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(thread.ref)}
    >
      <MessageSquareIcon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 @min-[600px]:contents">
        <div className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{thread.title}</div>
        {thread.branch && (
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground @min-[600px]:order-1 @min-[600px]:w-24">
            <GitBranchIcon className="size-3 shrink-0" />
            <span className="truncate">{thread.branch}</span>
          </div>
        )}
      </div>
      <Status state={thread.status} />
    </Link>
  );
}

export function OpenThreads({
  project,
  threads,
}: {
  project: Project;
  threads: readonly Conversation[];
}) {
  const gt = useGT();
  const [rename, setRename] = useState<{ key: string; original: string; title: string } | null>(
    null,
  );
  const update = useOrchestrationCommand(threadEnvironment.updateMetadata);
  // Share T3's menu and command subscriptions across all rows in this checkout.
  const { openMenu } = useThreadActionMenu({
    threadRef: null,
    projectCwd: project.details.workspaceRoot,
    canShareWithGuest: false,
    onStartRename: (ref) => {
      const shell = readThreadShell(ref);
      if (shell?.projectId === project.ref.projectId)
        setRename({ key: scopedThreadKey(ref), original: shell.title, title: shell.title });
    },
  });
  return (
    <ul className="mt-2 divide-y border-y">
      {threads.map((thread) => {
        const key = scopedThreadKey(thread.ref);
        return (
          <li key={key} className="flex min-h-12 items-center gap-1">
            {rename?.key === key ? (
              <ThreadRenameInput
                title={rename.title}
                className="mx-3 h-8"
                onTitleChange={(title) => setRename({ ...rename, title })}
                onCancel={() => setRename(null)}
                onCommit={() => {
                  setRename(null);
                  const title = rename.title.trim();
                  if (!title) {
                    toastManager.add({ type: "warning", title: gt`Thread title cannot be empty` });
                    return;
                  }
                  if (title === rename.original || title === thread.title) return;
                  const { environmentId, threadId } = thread.ref;
                  void update({ environmentId, input: { threadId, title } });
                }}
              />
            ) : (
              <>
                <ThreadRow thread={thread} />
                <Button
                  variant="ghost-muted"
                  size="icon"
                  className="mr-1 max-sm:size-11"
                  aria-label={gt`Thread actions for ${{ title: thread.title }}`}
                  aria-haspopup="menu"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    openMenu(
                      { x: rect.left, y: rect.bottom + 4 },
                      contextMenuSourceOf(event),
                      thread.ref,
                    );
                  }}
                >
                  <EllipsisIcon aria-hidden />
                </Button>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
