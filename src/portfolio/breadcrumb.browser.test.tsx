import "~/index.css";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { ChatHeader } from "~/components/chat/ChatHeader";
import { SidebarProvider } from "~/components/ui/sidebar";
import { render } from "../../../test/render";
import { CockpitNavigation } from "./CockpitNavigation";

it("switches the project breadcrumb between new thread and the exact Cockpit checkout", async () => {
  const onNewThread = vi.fn();
  const environmentId = EnvironmentId.make("studio");
  const project = {
    id: ProjectId.make("shared"),
    environmentId,
    title: "Library",
    workspaceRoot: "/projects/library",
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    scripts: [],
  };
  await using screen = await render(
    <SidebarProvider>
      <CockpitNavigation />
      <ChatHeader
        activeThreadEnvironmentId={environmentId}
        activeThreadId={ThreadId.make("review")}
        activeThreadTitle="Review"
        isServerThread
        activeProject={project}
        parentThreadLink={null}
        onOpenThread={() => {}}
        rightPanelOpen={false}
        onNewThreadInProject={onNewThread}
      />
    </SidebarProvider>,
    { router: "/studio/review" },
  );
  const mode = screen.getByRole("switch", { name: "Cockpit view" });
  if (mode.element().getAttribute("aria-checked") === "true") await mode.click();
  await screen.getByRole("button", { name: /New thread in Library/ }).click();
  expect(onNewThread).toHaveBeenCalledTimes(1);
  await mode.click();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/cockpit"));
  screen.router!.history.back();
  await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/studio/review"));
  await screen.getByRole("link", { name: /Open Library in Cockpit/ }).click();
  await vi.waitFor(() =>
    expect(screen.router!.state.location.search).toEqual({
      env: environmentId,
      project: project.id,
    }),
  );
  expect(screen.router!.state.location.pathname).toBe("/cockpit");
  expect(onNewThread).toHaveBeenCalledTimes(1);
  await mode.click();
});
