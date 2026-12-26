import type { OrchestrationV2ThreadProjection, ScopedProjectRef } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { isBriefSource } from "../native/threads";
import type { Conversation } from "../portfolio/projects";

export type Field = "goal" | "next" | "watch";
export type Brief = Partial<
  Record<
    Field,
    {
      text: string;
      turn: number;
      time: string;
      earlier: boolean;
    }
  >
>;

// Read only standalone labels. Code examples and quoted instructions aren't status lines.
function fields(text: string) {
  const values: Partial<Record<Field, string>> = {};
  let fence = "";
  for (const line of text.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker.startsWith(fence)) fence = "";
      continue;
    }
    if (fence) continue;
    const match = /^ {0,3}(?:[-*+]\s+)?(?:\*\*)?(goal|next|watch)(?:\*\*)?:(?:\*\*)?\s*(.*)$/i.exec(
      line,
    );
    if (!match) continue;
    const value = match[2]!.trim();
    if (value)
      values[match[1]!.toLowerCase() as Field] =
        value.length <= 400 ? value : value.slice(0, 400) + "…";
  }
  return values;
}

// One display-only brief from the loaded, visible part of a single T3 conversation.
export function readBrief(
  project: ScopedProjectRef,
  source: Conversation,
  { thread, runs, visibleTurnItems }: OrchestrationV2ThreadProjection,
): Brief | null {
  if (
    !source.briefSource ||
    project.environmentId !== source.ref.environmentId ||
    thread.projectId !== project.projectId ||
    thread.id !== source.ref.threadId ||
    thread.worktreePath !== source.briefSource.worktree ||
    !isBriefSource(thread)
  )
    return null;

  const byId = new Map(
    runs.filter((run) => run.threadId === thread.id).map((run) => [run.id, run]),
  );
  const brief: Brief = {};
  let newerReply = false;
  let newerPlan = false;
  for (const row of visibleTurnItems.toSorted((a, b) => b.position - a.position)) {
    const { item } = row;
    if (
      row.visibility !== "local" ||
      row.sourceThreadId !== thread.id ||
      item.threadId !== thread.id ||
      item.type !== "assistant_message" ||
      item.streaming ||
      item.status !== "completed" ||
      item.delivery === "async" ||
      (item.phase && item.phase !== "final_answer")
    )
      continue;
    const run = item.runId && byId.get(item.runId);
    const earlier = newerReply || item.runId !== source.briefSource.latest;
    newerReply = true;
    if (!run || run.status !== "completed" || item.textOmitted) continue;
    const lines = fields(item.text);
    for (const name of ["goal", "next", "watch"] as const) {
      const text = lines[name];
      // A new plan without Watch retires old risks.
      if (!text || brief[name] || (name === "watch" && newerPlan)) continue;
      brief[name] = {
        text,
        turn: run.ordinal,
        time: DateTime.formatIso(item.completedAt ?? item.updatedAt),
        earlier,
      };
    }
    if (lines.next || lines.goal) newerPlan = true;
    if (brief.goal && brief.next) break;
  }
  return brief;
}
