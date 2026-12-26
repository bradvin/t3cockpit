import "~/index.css";
import { expect, it } from "vite-plus/test";
import { EMPTY_ENVIRONMENT_THREAD_STATE } from "@t3tools/client-runtime/state/threads";
import {
  EnvironmentId,
  NodeId,
  ThreadId,
  type OrchestrationV2ProjectedTurnItem,
  RuntimeRequestId,
  TurnItemId,
  type OrchestrationV2ThreadProjection,
} from "@t3tools/contracts";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import * as Option from "effect/Option";
import { makeThreadProjectionFixture } from "~/test-fixtures";
import { render } from "../../../test/render";
import { threadWithHistory } from "../../../test/fakeEnvironment";
import { responseBeforeQuestion } from "./QuestionContext";
import { indexProjects } from "../portfolio/projects";
import { AnswerForm, currentQuestion } from "./InlineQuestion";

const base = makeThreadProjectionFixture();
const env = EnvironmentId.make("laptop");
const ref = scopeProjectRef(env, base.thread.projectId);
const thread = {
  ref: scopeThreadRef(env, base.thread.id),
  project: ref,
  title: "Choose the audience for the introduction",
  status: "input" as const,
  directQuestion: { id: "ask", worktree: null },
  branch: "main",
  updatedAt: "2026-12-26T12:00:00Z",
};
const project = indexProjects(
  [
    {
      ref,
      machine: { label: "Laptop", state: "live", canOperate: true, canReadBriefs: true },
      details: {
        environmentId: env,
        title: "Atlas docs",
        workspaceRoot: "/atlas",
        projectIcon: null,
        faviconPath: null,
        repositoryIdentity: null,
      },
    },
  ],
  [thread],
)[0]!;
const requestId = RuntimeRequestId.make("ask");
const nodeId = NodeId.make("plan");
const now = base.updatedAt;
const projection: OrchestrationV2ThreadProjection = {
  ...base,
  runtimeRequests: [
    {
      id: requestId,
      nodeId,
      providerTurnId: null,
      nativeRequestRef: null,
      kind: "user_input",
      status: "pending",
      responseCapability: { type: "message" },
      createdAt: now,
      resolvedAt: null,
    },
  ],
  turnItems: [
    {
      id: TurnItemId.make("item"),
      threadId: base.thread.id,
      runId: null,
      nodeId,
      providerThreadId: null,
      providerTurnId: null,
      nativeItemRef: null,
      parentItemId: null,
      ordinal: 0,
      status: "completed",
      title: null,
      startedAt: now,
      completedAt: now,
      updatedAt: now,
      type: "user_input_request",
      requestId,
      responseMode: "message",
      questions: [
        {
          id: "who",
          header: "Audience",
          question: "Who should the introduction be written for?",
          required: true,
          options: [
            {
              label: "Operators",
              value: "ops",
              description: "People coordinating projects across machines",
            },
            { label: "Developers", description: "People building the integration" },
          ],
        },
      ],
    },
  ],
};
const { items } = threadWithHistory(base.thread.id, 2);
const assistant = items.find((item) => item.type === "assistant_message")!;
const requestItem = projection.turnItems[0]!;
function visible(
  item: OrchestrationV2ProjectedTurnItem["item"],
  position: number,
): OrchestrationV2ProjectedTurnItem {
  return {
    item,
    position,
    visibility: "local",
    sourceThreadId: item.threadId,
    sourceItemId: item.id,
  };
}
const explanation =
  "The draft currently mixes setup instructions with day-to-day monitoring. I can focus the opening on one audience.";
const lastLine = "I recommend starting with operators.";
const reply = {
  ...assistant,
  phase: "commentary" as const,
  text: explanation + "\n\n" + "More background on the two roles. ".repeat(20) + lastLine,
};
const withContext = {
  ...projection,
  visibleTurnItems: [visible(reply, 1), visible(requestItem, 2)],
};

it("selects visible assistant text before this question, even when later messages arrive", () => {
  const prior = visible({ ...assistant, text: "Earlier answer" }, 0);
  const rows = [
    visible(requestItem, 5),
    visible({ ...assistant, text: "Sent after the question" }, 6),
    visible(reply, 1),
    prior,
    visible({ ...assistant, streaming: true, text: "In progress" }, 2),
    visible({ ...assistant, threadId: ThreadId.make("elsewhere"), text: "Different thread" }, 3),
    { ...visible(assistant, 4), visibility: "inherited" as const },
  ];
  expect(responseBeforeQuestion({ ...projection, visibleTurnItems: rows }, requestId)).toBe(
    reply.text,
  );
  expect(responseBeforeQuestion(withContext, RuntimeRequestId.make("unrelated"))).toBeNull();
  expect(
    responseBeforeQuestion(
      { ...projection, visibleTurnItems: [visible(requestItem, 1)] },
      requestId,
    ),
  ).toBeNull();
});
it("uses the matching message when T3 omits the body from the timeline", () => {
  const stub = { ...reply, text: "", textOmitted: true as const };
  const data = { ...projection, visibleTurnItems: [visible(stub, 1), visible(requestItem, 2)] };
  const message = {
    id: stub.messageId,
    threadId: base.thread.id,
    role: "assistant" as const,
    nodeId,
    runId: stub.runId,
    createdBy: "agent" as const,
    creationSource: "mcp" as const,
    createdAt: now,
    updatedAt: now,
    attachments: [],
    text: explanation,
    streaming: false,
  };
  expect(responseBeforeQuestion(data, requestId)).toBeNull();
  expect(responseBeforeQuestion({ ...data, messages: [message] }, requestId)).toBe(explanation);
});

const live = {
  ...EMPTY_ENVIRONMENT_THREAD_STATE,
  status: "live" as const,
  data: Option.some(withContext),
};
const question = currentQuestion(live, project, thread)!;

it("rejects missing, stale, ambiguous, non-resumable or out-of-scope requests", () => {
  expect(question.requestId).toBe(requestId);
  expect(
    currentQuestion(live, project, {
      ...thread,
      directQuestion: { id: "ask", worktree: "/different" },
    }),
  ).toBeNull();
  expect(
    currentQuestion(live, project, {
      ...thread,
      directQuestion: { id: "different", worktree: null },
    }),
  ).toBeNull();
  expect(currentQuestion({ ...live, status: "cached" }, project, thread)).toBeNull();
  expect(
    currentQuestion(
      live,
      { ...project, machine: { ...project.machine, canOperate: false } },
      thread,
    ),
  ).toBeNull();
  expect(
    currentQuestion(live, project, {
      ...thread,
      ref: scopeThreadRef(EnvironmentId.make("studio"), base.thread.id),
    }),
  ).toBeNull();
  const request = projection.runtimeRequests[0]!;
  const check = (runtimeRequests: OrchestrationV2ThreadProjection["runtimeRequests"]) =>
    currentQuestion(
      { ...live, data: Option.some({ ...projection, runtimeRequests }) },
      project,
      thread,
    );
  expect(check([])).toBeNull();
  expect(check([request, { ...request, id: RuntimeRequestId.make("another") }])).toBeNull();
  expect(check([{ ...request, status: "resolved" }])).toBeNull();
  expect(
    check([{ ...request, responseCapability: { type: "not_resumable", reason: "expired" } }]),
  ).toBeNull();
});
it("sends only on an explicit click and submits the exact choice value once", async () => {
  const sent: unknown[] = [];
  await using screen = await render(
    <AnswerForm
      input={question}
      send={async (a) => {
        sent.push(a);
        return true;
      }}
    />,
  );
  const send = screen.getByRole("button", { name: "Send answer" });
  await expect.element(send).toBeDisabled();
  await screen.getByRole("radio", { name: /Operators/ }).click();
  expect(sent).toEqual([]);
  await send.click();
  expect(sent).toEqual([{ who: "ops" }]);
  await expect.element(screen.getByRole("button", { name: "Sent" })).toBeDisabled();
});
it("combines free text with multi-select answers and avoids retry on uncertain delivery", async () => {
  const sent: unknown[] = [];
  const q = question.questions[0]!;
  await using screen = await render(
    <AnswerForm
      input={{
        ...question,
        questions: [
          q,
          {
            ...q,
            id: "review",
            question: "Who should review?",
            multiSelect: true,
            minSelections: 2,
            allowCustomAnswer: false,
          },
        ],
      }}
      send={async (a) => {
        sent.push(a);
        return false;
      }}
    />,
  );
  await screen.getByRole("textbox").fill("Designers");
  await screen.getByRole("checkbox", { name: /Operators/ }).click();
  const send = screen.getByRole("button", { name: "Send answer" });
  await expect.element(send).toBeDisabled();
  await screen.getByRole("checkbox", { name: /Developers/ }).click();
  await send.click();
  expect(sent).toEqual([{ who: "Designers", review: ["ops", "Developers"] }]);
  await expect.element(send).toBeDisabled();
  await expect.element(screen.getByText(/Answer unconfirmed/)).toBeVisible();
});

it("previews a live request in the inbox and keeps an unsent answer through collapse", async () => {
  const { RegistryProvider, useAtomMount } = await import("@effect/atom-react");
  const { AsyncResult } = await import("effect/reactivity");
  const { environmentThreadStateAtom } = await import("~/state/threads");
  const { InboxFeed } = await import("../portfolio/InboxFeed");
  const atom = environmentThreadStateAtom(env, thread.ref.threadId);
  const inventory = {
    ready: true,
    projects: [project],
    machines: new Map([[env, project.machine]]),
  };
  function Fixture({ current }: { current: typeof project }) {
    useAtomMount(atom);
    return <InboxFeed inventory={{ ...inventory, projects: [current] }} />;
  }
  const panel = (current: typeof project) => (
    <RegistryProvider initialValues={[[atom, AsyncResult.success(live), { skipInitialRun: true }]]}>
      <Fixture current={current} />
    </RegistryProvider>
  );
  await using screen = await render(panel(project), { router: "/cockpit" });
  await expect
    .element(screen.getByText("Who should the introduction be written for?"))
    .toBeVisible();
  await expect.element(screen.getByText(/The draft currently mixes/)).toBeVisible();
  await screen.getByRole("button", { name: "Answer" }).click();
  await screen.getByRole("radio", { name: /Operators/ }).click();
  await expect.element(screen.getByText(/I recommend starting with operators/)).toBeVisible();
  await screen.getByRole("button", { name: "Show full response" }).click();
  await expect.element(screen.getByText(/I recommend starting with operators/)).toBeVisible();
  await screen.getByRole("button", { name: "Show less" }).click();
  await expect.element(screen.getByRole("radio", { name: /Operators/ })).toBeChecked();
  await screen.getByRole("button", { name: "Close" }).click();
  await screen.getByRole("button", { name: "Answer" }).click();
  await expect.element(screen.getByRole("radio", { name: /Operators/ })).toBeChecked();
  expect(screen.router!.state.location.pathname).toBe("/cockpit");
  await screen.rerender(
    panel({ ...project, details: { ...project.details, workspaceRoot: "/different" } }),
  );
  await expect
    .element(screen.getByRole("button", { name: "Answer" }))
    .toHaveAttribute("aria-expanded", "false");
  await screen.getByRole("button", { name: "Answer" }).click();
  await expect.element(screen.getByRole("radio", { name: /Operators/ })).not.toBeChecked();
});
