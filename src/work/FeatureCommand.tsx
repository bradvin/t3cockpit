import { Link } from "@tanstack/react-router";
import {
  AuthFilesystemReadScope,
  type WorkflowDefinitionFiles,
  type WorkflowRunsSnapshot,
} from "@t3tools/contracts";
import { useEnvironmentScope } from "~/state/session";
import definition from "~/cockpit-feature.txt?raw";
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
  const [open, setOpen] = useState(false);
  return (
    <details className="w-full text-xs" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer py-2 font-medium">
        <T>Feature workflow</T>
      </summary>
      {open && <WorkflowSetup project={project} entry={entry} />}
    </details>
  );
}

export function matchesWorkflow(
  files: Pick<WorkflowDefinitionFiles, "revision" | "problem" | "problems" | "files">,
  live: Pick<WorkflowRunsSnapshot, "definition" | "workflows">,
) {
  const matches = live.workflows.filter((w) => w.name === "cockpit-feature");
  const file = files.files.find((f) => f.name === "cockpit-feature.ts");
  return (
    !files.problem &&
    !files.problems.length &&
    live.definition?.revision === files.revision &&
    !live.definition.problem &&
    matches.length === 1 &&
    matches[0]?.version === 1 &&
    !matches[0].triggers.length &&
    !!file &&
    !file.problems.length &&
    file.workflows.includes("cockpit-feature@1") &&
    file.source.trim() === definition.trim()
  );
}

function WorkflowSetup({ project, entry }: { project: Project; entry: Entry }) {
  const environmentId = project.ref.environmentId;
  const canRead = useEnvironmentScope(environmentId, AuthFilesystemReadScope);
  const files = useEnvironmentQuery(
    canRead ? serverEnvironment.workflowDefinition({ environmentId, input: {} }) : null,
    useMessages(),
  );
  const [failed, setFailed] = useState(false);
  const { copyToClipboard, isCopied } = useCopyToClipboard({ onError: () => setFailed(true) });
  const query = useEnvironmentQuery(
    serverEnvironment.workflowsLive({ environmentId: project.ref.environmentId, input: {} }),
    useMessages(),
  );
  const command = featureCommand(project, entry);
  if (!canRead || files.error || query.error || !command)
    return (
      <p>
        <T>Cannot verify the workflow on this machine.</T>
      </p>
    );
  if (!files.data || !query.data)
    return (
      <p>
        <T>Checking workflow…</T>
      </p>
    );
  if (!matchesWorkflow(files.data, query.data))
    return (
      <div className="space-y-2">
        <p>
          <T>
            Use T3 Definitions to review and add cockpit-feature.ts. Keep existing definitions
            intact. Reopen here after T3 loads the matching version.
          </T>
        </p>
        <button
          className={actionClass}
          type="button"
          onClick={() => copyToClipboard(definition, undefined)}
        >
          {isCopied ? <T>Copied</T> : <T>Copy definition</T>}
        </button>{" "}
        <Link
          className={actionClass}
          to="/workflows"
          search={{ env: environmentId, definitions: true }}
        >
          <T>Open definitions</T>
        </Link>
        {failed && (
          <p role="status">
            <T>Unable to copy the definition.</T>
          </p>
        )}
      </div>
    );
  return (
    <>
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
    </>
  );
}
