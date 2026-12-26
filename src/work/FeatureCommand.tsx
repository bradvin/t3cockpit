import { T, useMessages } from "gt-react";
import { useState } from "react";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import type { Project } from "../portfolio/projects";
import { actionClass } from "./Actions";

type Entry = { key: string; brief: string };
// The desktop exposes no workflow start RPC. Produce one POSIX argument, never execute it.
// Encode apostrophes inside JSON so even newlines and pasted issue text stay data.
export function featureCommand(project: Project, entry: Entry) {
  if (!/^[a-f0-9-]{36}$/.test(entry.key)) return null;
  const payload = JSON.stringify({
    environment: project.ref.environmentId,
    project: project.ref.projectId,
    checkout: project.details.workspaceRoot,
    brief: entry.brief,
  }).replaceAll("'", "\\u0027");
  return (
    "t3 workflow start cockpit-feature --key cockpit-" + entry.key + " --input '" + payload + "'"
  );
}

export function FeatureCommand({ project, entry }: { project: Project; entry: Entry }) {
  const [failed, setFailed] = useState(false);
  const { copyToClipboard, isCopied } = useCopyToClipboard({ onError: () => setFailed(true) });
  const query = useEnvironmentQuery(
    serverEnvironment.workflowsLive({ environmentId: project.ref.environmentId, input: {} }),
    useMessages(),
  );
  const matches = query.data?.workflows.filter((w) => w.name === "cockpit-feature");
  const command = featureCommand(project, entry);
  if (
    query.error ||
    !command ||
    matches?.length !== 1 ||
    matches[0]?.version !== 1 ||
    matches[0].triggers.length
  )
    return null;
  return (
    <details className="w-full text-xs">
      <summary className="cursor-pointer py-2 font-medium">
        <T>Feature workflow</T>
      </summary>
      <p className="mb-2 text-muted-foreground">
        <T>
          Review the brief and run this command in the selected machine’s local T3 terminal. It
          starts intake. Later steps can use model credits. Shell history may retain the brief.
        </T>
      </p>
      <code className="mb-2 block whitespace-pre-wrap rounded-md bg-muted p-2 [overflow-wrap:anywhere]">
        {command}
      </code>
      <button
        className={actionClass}
        type="button"
        onClick={() => {
          setFailed(false);
          copyToClipboard(command, undefined);
        }}
      >
        {isCopied ? <T>Copied</T> : <T>Copy command</T>}
      </button>
      {failed && (
        <p role="status">
          <T>Copy the command manually.</T>
        </p>
      )}
    </details>
  );
}
