import type { WorkflowRun, WorkflowQuestion } from "@t3tools/contracts";
import type { Project } from "../portfolio/projects";

type Run = Pick<WorkflowRun, "subject" | "tags">;
export function workflowProject({ subject, tags }: Run, environment: string) {
  const address = subject?.address;
  if (address && typeof address === "object" && !Array.isArray(address) && "projectId" in address) {
    if (
      "environmentId" in address &&
      address.environmentId != null &&
      address.environmentId !== environment
    )
      return;
    return typeof address.projectId === "string" ? address.projectId : undefined;
  }
  const projects = tags?.filter((t) => t.startsWith("cockpit-project:"));
  const machines = tags?.filter((t) => t.startsWith("cockpit-environment:"));
  if (
    projects?.length !== 1 ||
    machines?.length !== 1 ||
    machines[0] !== "cockpit-environment:" + environment
  )
    return;
  return projects[0]!.slice("cockpit-project:".length);
}

type Report = {
  environmentId: string;
  result:
    | { _tag: "Initial" | "Failure" }
    | {
        _tag: "Success";
        value: {
          runs: readonly (Run & Pick<WorkflowRun, "status" | "runId">)[];
          questions: readonly Pick<WorkflowQuestion, "runId">[];
        };
      };
};
// Run labels are for attention and navigation only. They cannot authorize an operation.
export function withWorkflowStatus(projects: Project[], reports: readonly Report[]) {
  const states = new Map<string, { attention: number; running: boolean }>();
  for (const { environmentId, result } of reports) {
    if (result._tag !== "Success") continue;
    const pending = new Set(result.value.questions.map((q) => q.runId));
    for (const run of result.value.runs) {
      const id = workflowProject(run, environmentId);
      if (!id) continue;
      const key = JSON.stringify([environmentId, id]);
      const state = states.get(key) ?? { attention: 0, running: false };
      if (pending.has(run.runId) || run.status === "paused") state.attention++;
      if (run.status === "running") state.running = true;
      states.set(key, state);
    }
  }
  return projects.map((project): Project => {
    const status = states.get(JSON.stringify([project.ref.environmentId, project.ref.projectId]));
    if (!status || project.machine.state !== "live") return project;
    const attention = project.attention + status.attention;
    return {
      ...project,
      attention,
      state: attention ? "attention" : status.running ? "working" : project.state,
    };
  });
}
