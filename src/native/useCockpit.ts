import { useUiStateStore } from "~/uiStateStore";
import { serverEnvironment } from "~/state/server";
import { withWorkflowStatus } from "../work/scope";
import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { offersLinkedEnvironments } from "@t3tools/client-runtime/link-request";
import { AuthOrchestrationOperateScope, AuthOrchestrationReadScope } from "@t3tools/contracts";

import { useSnoozeWakeClock } from "~/components/Sidebar.logic";
import { useAllEnvironmentShellsBootstrapped, useProjects } from "~/state/entities";
import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import { useEnvironments } from "~/state/environments";
import { peerLinkEnvironment } from "~/state/peerLinks";
import { useEnvironmentsWithScope } from "~/state/session";
import { liveShellEnvironmentIdsAtom } from "~/state/shell";
import { environmentThreadShells } from "~/state/threads";
import { indexProjects, type Inventory, type Machine } from "../portfolio/projects";
import { peerCoverage } from "./coverage";
import { conversations, draftTargets } from "./threads";

// Names require only thread read access and do not probe linked machines.
const peerNames = environmentAtomList("cockpit:peer-names", (environmentId) =>
  peerLinkEnvironment.names({ environmentId, input: {} }),
);

export function useCockpit(): Inventory {
  const { environments, isReady } = useEnvironments();
  const projects = useProjects();
  // T3 hides delegated tasks with a listed parent, moved copies and tag-filtered threads.
  const threads = useAtomValue(environmentThreadShells.navigationThreadShellsAtom);
  const visits = useUiStateStore((s) => s.threadLastVisitedAtById);
  const bootstrapped = useAllEnvironmentShellsBootstrapped();
  const live = useAtomValue(liveShellEnvironmentIdsAtom);
  const readable = useEnvironmentsWithScope(environments, AuthOrchestrationReadScope);
  const writable = useEnvironmentsWithScope(environments, AuthOrchestrationOperateScope);
  const now = new Date(useSnoozeWakeClock(threads)).toISOString();
  const machines = new Map<string, Machine>();
  for (const { environmentId, label, connection, serverConfig } of environments) {
    const phase = connection.phase;
    const online = phase === "connected" && live.has(environmentId);
    const syncing = phase === "connected" || phase === "connecting" || phase === "reconnecting";
    machines.set(environmentId, {
      label,
      state: online ? "live" : syncing ? "loading" : "offline",
      workflows: serverConfig?.settings.workflowsEnabled === true,
      canOperate: writable.has(environmentId),
      canReadBriefs: readable.has(environmentId),
      readOnly: readable.has(environmentId) && !writable.has(environmentId),
    });
  }

  const hosts = environments.filter(
    (env) => env.connection.phase === "connected" && offersLinkedEnvironments(env.serverConfig),
  );
  const ids = hosts.map((env) => env.environmentId).filter((id) => readable.has(id));
  const names = useAtomValue(peerNames(environmentIdsKey(ids)));

  const workflowIds = environments
    .map((env) => env.environmentId)
    .filter((id) => {
      const machine = machines.get(id);
      return machine?.workflows && machine.canReadBriefs && machine.state === "live";
    });
  const reports = useAtomValue(serverEnvironment.workflowsLiveAcross(JSON.stringify(workflowIds)));
  const rows = projects.flatMap((project) => {
    const machine = machines.get(project.environmentId);
    if (!machine || project.archivedAt != null || project.isScratch) return [];
    return [{ ref: scopeProjectRef(project.environmentId, project.id), details: project, machine }];
  });
  return {
    ready: isReady && bootstrapped,
    machines,
    peers: peerCoverage(machines, names, hosts.length),
    workflows: reports,
    draftTargets: draftTargets(threads),
    projects: withWorkflowStatus(indexProjects(rows, conversations(threads, now, visits)), reports),
  };
}
