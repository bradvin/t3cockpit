import type { EnvironmentThreadState } from "@t3tools/client-runtime/state/threads";
import type { OrchestrationV2ThreadProjection, RuntimeRequestId } from "@t3tools/contracts";
import { splitsSurrogatePair } from "@t3tools/shared/assistantCitations";
import * as Option from "effect/Option";
import { T } from "gt-react";
import { useState } from "react";
import ChatMarkdown from "~/components/ChatMarkdown";
import { markdownPlainText } from "~/components/chat/timelineMinimapItems";
import type { Conversation, Project } from "../portfolio/projects";

// An asynchronous question can stay open while the agent sends later messages.
// Use its position in the visible timeline, never the current end of the thread.
export function responseBeforeQuestion(
  { thread, visibleTurnItems, messages }: OrchestrationV2ThreadProjection,
  requestId: RuntimeRequestId,
) {
  const local = visibleTurnItems.filter(
    (row) =>
      row.visibility === "local" &&
      row.sourceThreadId === thread.id &&
      row.item.threadId === thread.id,
  );
  const request = local.findLast(
    ({ item }) => item.type === "user_input_request" && item.requestId === requestId,
  );
  if (!request) return null;
  let position = -1;
  let response:
    | Extract<OrchestrationV2ThreadProjection["turnItems"][number], { type: "assistant_message" }>
    | undefined;
  for (const row of local) {
    const item = row.item;
    if (
      row.position >= request.position ||
      row.position <= position ||
      item.type !== "assistant_message" ||
      item.streaming ||
      item.status !== "completed"
    )
      continue;
    if (!item.textOmitted && !item.text.trim()) continue;
    response = item;
    position = row.position;
  }
  if (!response) return null;
  if (!response.textOmitted) return response.text;
  // T3 sometimes stores the body only on the matching message.
  const id = response.messageId;
  const text = messages.find(
    (m) => m.id === id && m.threadId === thread.id && m.role === "assistant" && !m.streaming,
  )?.text;
  return text?.trim() ? text : null;
}

// Preserve the conclusion, where the assistant often recommends an option.
function excerpt(text: string) {
  if (text.length <= 600) return markdownPlainText(text) || text;
  const endStart = text.length - 240;
  const start = text.slice(0, splitsSurrogatePair(text, 160) ? 159 : 160);
  const end = text.slice(splitsSurrogatePair(text, endStart) ? endStart + 1 : endStart);
  const first = start.replace(/\s+\S*$/u, "") || start;
  const last = end.replace(/^\S*\s+/u, "") || end;
  return (markdownPlainText(first) || first) + " … " + (markdownPlainText(last) || last);
}

export function QuestionContext({
  state,
  requestId,
  project,
  thread,
  compact = false,
}: {
  state: EnvironmentThreadState;
  requestId: RuntimeRequestId;
  project: Project;
  thread: Conversation;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (Option.isNone(state.data)) return null;
  const text = responseBeforeQuestion(state.data.value, requestId);
  if (!text) return null;
  const long = text.length > 600 || text.split("\n", 11).length > 10;
  if (compact)
    return (
      <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        <span className="font-medium">
          <T>Last response</T>
        </span>
        {" · "}
        {excerpt(text)}
      </div>
    );
  return (
    <div className="mb-3 min-w-0 border-b pb-3">
      <div className="mb-1 text-xs font-medium text-muted-foreground">
        <T>Last response</T>
      </div>
      {long && !expanded ? (
        <p className="leading-relaxed [overflow-wrap:anywhere]">{excerpt(text)}</p>
      ) : (
        <ChatMarkdown
          text={text}
          threadRef={thread.ref}
          cwd={thread.directQuestion?.worktree ?? project.details.workspaceRoot}
          lineBreaks
          className="min-w-0 max-w-full overflow-x-auto text-sm [overflow-wrap:anywhere]"
        />
      )}
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-1 rounded-sm py-1 text-xs font-medium text-info-foreground underline underline-offset-2 max-sm:min-h-11"
        >
          {expanded ? <T>Show less</T> : <T>Show full response</T>}
        </button>
      )}
    </div>
  );
}
