import {
  threadAwaitsAdoption,
  threadHandoffClosesComposer,
} from "@t3tools/client-runtime/state/peerLinks";
import { RegistryContext } from "@effect/atom-react";
import type { EnvironmentThreadState } from "@t3tools/client-runtime/state/threads";
import {
  derivePendingThreadRequests,
  seedUserInputDraftAnswers,
  userInputDraftKey,
  type ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import {
  buildPendingUserInputAnswers,
  isPendingUserInputOptionSelected,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import { AuthOrchestrationOperateScope, liveQuestionRequestIds } from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult } from "effect/reactivity";
import { T, useGT } from "gt-react";
import { use, useId, useRef, useState } from "react";
import {
  environmentThreadStateAtom,
  threadEnvironment,
  useEnvironmentThread,
} from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { readProject, readThreadShell } from "~/state/entities";
import { readEnvironmentScope } from "~/state/session";
import {
  usePendingUserInputAnswers,
  questionAttachmentDraftId,
  countQuestionAttachments,
  hasActiveVoiceInputForQuestionRequest,
} from "~/questionAttachments";
import type { Conversation, Project } from "../portfolio/projects";
import { matchesCheckout } from "./Actions";
import { QuestionContext } from "./QuestionContext";
import { Button } from "~/components/ui/button";

// A thread row can also represent a child request or guest message. Only a native,
// directly addressed question can be answered from the inbox.
export function currentQuestion(
  state: EnvironmentThreadState,
  project: Project,
  thread: Conversation,
) {
  if (
    state.status !== "live" ||
    Option.isSome(state.error) ||
    Option.isNone(state.data) ||
    !project.machine.canOperate ||
    project.machine.state !== "live" ||
    project.ref.environmentId !== thread.ref.environmentId ||
    thread.status !== "input"
  )
    return null;
  const data = state.data.value;
  if (
    data.thread.id !== thread.ref.threadId ||
    data.thread.projectId !== project.ref.projectId ||
    data.thread.archivedAt ||
    data.thread.deletedAt
  )
    return null;
  const requests = data.runtimeRequests.filter((r) => r.status === "pending");
  const request = requests[0];
  if (
    requests.length !== 1 ||
    !request ||
    request.kind !== "user_input" ||
    request.id !== thread.directQuestion?.id ||
    data.thread.worktreePath !== thread.directQuestion.worktree ||
    threadHandoffClosesComposer(data.thread.handoff) ||
    threadAwaitsAdoption(data.thread) ||
    request.responseCapability.type === "not_resumable"
  )
    return null;
  if (
    request.responseCapability.type === "live" &&
    !liveQuestionRequestIds(data).includes(request.id)
  )
    return null;
  const input = derivePendingThreadRequests(data).userInputs[0];
  if (
    !input ||
    !input.questions.length ||
    new Set(input.questions.map((q) => q.id)).size !== input.questions.length
  )
    return null;
  return input;
}

function hasDraft(
  { ref: { environmentId, threadId } }: Conversation,
  input: ThreadPendingUserInput,
) {
  const key = userInputDraftKey(environmentId, threadId, input.requestId);
  const keys = input.questions.map((q) =>
    questionAttachmentDraftId(environmentId, threadId, input.requestId, q.id),
  );
  return (
    Object.keys(usePendingUserInputAnswers.getState()[key] ?? {}).length > 0 ||
    countQuestionAttachments(keys) > 0 ||
    hasActiveVoiceInputForQuestionRequest(environmentId, threadId, input.requestId, input.questions)
  );
}

type Answer = NonNullable<ReturnType<typeof buildPendingUserInputAnswers>>;
export function AnswerForm({
  input,
  send,
}: {
  input: ThreadPendingUserInput;
  send: (answers: Answer) => Promise<boolean>;
}) {
  const gt = useGT();
  const formId = useId();
  const [drafts, setDrafts] = useState<Record<string, PendingUserInputDraftAnswer>>(() =>
    seedUserInputDraftAnswers(input.questions, {}),
  );
  const [status, setStatus] = useState<"editing" | "sending" | "sent" | "check">("editing");
  const submitted = useRef(false);
  const answers = buildPendingUserInputAnswers(input.questions, drafts);
  const locked = status !== "editing";
  const submit = async () => {
    if (submitted.current || !answers) return;
    submitted.current = true;
    setStatus("sending");
    try {
      setStatus((await send(answers)) ? "sent" : "check");
    } catch {
      setStatus("check");
    }
  };
  return (
    <div className="space-y-4">
      {input.questions.map((q) => {
        const draft = drafts[q.id];
        const custom =
          q.allowCustomAnswer !== false &&
          !(q.multiSelect && q.required && q.minSelections !== undefined);
        const change = (value: PendingUserInputDraftAnswer) =>
          setDrafts((prev) => ({ ...prev, [q.id]: value }));
        return (
          <fieldset key={q.id} disabled={locked} className="min-w-0 space-y-2">
            <legend className="mb-2 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">
              {q.question}
            </legend>
            {q.multiSelect && q.minSelections !== undefined && (
              <p className="text-xs text-muted-foreground">{gt`Minimum selections · ${{ count: q.minSelections }}`}</p>
            )}
            {q.options.map((opt) => {
              const value = opt.value ?? opt.label;
              const chosen = isPendingUserInputOptionSelected(q, draft, value);
              return (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-start gap-2 rounded-md border dark:border-foreground/25 bg-background px-3 py-2 has-checked:border-info/50 has-checked:bg-info/10"
                >
                  <input
                    type={q.multiSelect ? "checkbox" : "radio"}
                    name={JSON.stringify([formId, q.id])}
                    className="mt-1 shrink-0"
                    checked={chosen}
                    onChange={() => change(togglePendingUserInputOptionSelection(q, draft, value))}
                  />
                  <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {opt.label}
                    {opt.description && opt.description !== opt.label && (
                      <span className="block text-xs text-muted-foreground">{opt.description}</span>
                    )}
                    {opt.preview && <span className="mt-1 block text-xs">{opt.preview}</span>}
                  </span>
                </label>
              );
            })}
            {custom && (
              <textarea
                className="min-h-16 w-full rounded-md border dark:border-foreground/25 bg-background p-2"
                aria-label={q.question}
                placeholder={q.options.length ? gt`Or type your own answer` : gt`Your answer`}
                value={draft?.customAnswer ?? ""}
                onChange={(e) => change(setPendingUserInputCustomAnswer(q, draft, e.target.value))}
              />
            )}
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={!answers || locked}
          onClick={() => void submit()}
          className="max-sm:min-h-11"
        >
          {status === "sending" ? (
            <T>Sending…</T>
          ) : status === "sent" ? (
            <T>Sent</T>
          ) : (
            <T>Send answer</T>
          )}
        </Button>
        <span role="status" className="text-xs text-muted-foreground">
          {status === "check" ? (
            <T>Answer unconfirmed. Check the thread before trying again.</T>
          ) : status === "sent" ? (
            <T>Waiting for the thread to update.</T>
          ) : (
            <T>Answering can resume the agent.</T>
          )}
        </span>
      </div>
    </div>
  );
}

export function QuestionPreview({ project, thread }: { project: Project; thread: Conversation }) {
  const state = useEnvironmentThread(thread.ref.environmentId, thread.ref.threadId);
  const input = currentQuestion(state, project, thread);
  if (!input) return null;
  return (
    <>
      <QuestionContext
        compact
        state={state}
        requestId={input.requestId}
        project={project}
        thread={thread}
      />
      <div className="mt-1 line-clamp-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
        {input.questions[0]?.question}
      </div>
    </>
  );
}

export function InlineQuestion({ project, thread }: { project: Project; thread: Conversation }) {
  const { environmentId, threadId } = thread.ref;
  const registry = use(RegistryContext);
  const state = useEnvironmentThread(environmentId, threadId);
  const input = currentQuestion(state, project, thread);
  const respond = useOrchestrationCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const send = async (answers: Answer) => {
    if (!input || hasDraft(thread, input)) return false;
    const shell = readThreadShell(thread.ref);
    if (
      !shell?.hasPendingUserInput ||
      shell.source.pendingRuntimeRequest?.id !== input.requestId ||
      shell.source.pendingRuntimeRequest.userOnly ||
      shell.hasPendingApprovals ||
      shell.worktreePath !== thread.directQuestion?.worktree ||
      threadHandoffClosesComposer(shell.handoff) ||
      threadAwaitsAdoption(shell.source) ||
      shell.projectId !== project.ref.projectId ||
      shell.archivedAt ||
      shell.deletedAt ||
      !matchesCheckout(
        project,
        readProject(project.ref),
        readEnvironmentScope(environmentId, AuthOrchestrationOperateScope),
      )
    )
      return false;
    const latest = registry.get(environmentThreadStateAtom(environmentId, threadId));
    if (
      !AsyncResult.isSuccess(latest) ||
      JSON.stringify(currentQuestion(latest.value, project, thread)) !== JSON.stringify(input)
    )
      return false;
    const result = await respond({
      environmentId,
      input: { threadId, requestId: input.requestId, answers },
    });
    return result._tag === "Success";
  };
  return (
    <div className="mb-3 rounded-lg border bg-muted/30 p-3 text-sm sm:ml-10 sm:mr-3">
      {input && (
        <QuestionContext
          key={input.requestId}
          state={state}
          requestId={input.requestId}
          project={project}
          thread={thread}
        />
      )}
      {input && !hasDraft(thread, input) ? (
        <AnswerForm key={JSON.stringify(input)} input={input} send={send} />
      ) : state.status === "empty" && Option.isNone(state.error) ? (
        <T>Loading question…</T>
      ) : (
        <T>Open the thread to check this request or continue an existing draft.</T>
      )}
    </div>
  );
}
