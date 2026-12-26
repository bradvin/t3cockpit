import { randomUUID } from "~/lib/utils";
import { FeatureCommand } from "./FeatureCommand";
import { ListChecksIcon, ChevronRightIcon } from "lucide-react";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { useState } from "react";
import { copyKey } from "../portfolio/preferences";
import type { Project } from "../portfolio/projects";
import { actionClass, DraftButton } from "./Actions";

const item = Schema.Struct({ key: Schema.String, brief: Schema.String, done: Schema.Boolean });
const list = Schema.Array(item);
export function Tracked({ project }: { project: Project }) {
  const gt = useGT();
  const [items, setItems] = useLocalStorage("t3cockpit:work:v1:" + copyKey(project), [], list);
  const [value, setValue] = useState("");
  const open = items.filter((i) => !i.done);
  return (
    <details className="group text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <ListChecksIcon aria-hidden className="size-4 text-muted-foreground" />
        <T>Tracked work</T>
        <span className="ml-auto text-xs text-muted-foreground">{open.length}</span>
        <ChevronRightIcon
          aria-hidden
          className="size-4 text-muted-foreground group-open:rotate-90"
        />
      </summary>
      <p className="my-2 text-xs text-muted-foreground">
        <T>Stored on this device. Tracking starts no thread. Keep secrets out of briefs.</T>
      </p>
      <form
        className="mb-3 flex items-start gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const brief = value.trim();
          if (!brief) return;
          const key = randomUUID();
          setItems((previous) =>
            previous.some((i) => i.brief === brief && !i.done)
              ? previous
              : [{ key, brief, done: false }, ...previous],
          );
          setValue("");
        }}
      >
        <textarea
          className="min-w-0 flex-1 rounded-md border p-2"
          aria-label={gt`Work brief`}
          rows={2}
          maxLength={10000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={gt`Add a task or issue URL`}
        />
        <button className={actionClass} disabled={!value.trim()} type="submit">
          <T>Track</T>
        </button>
      </form>
      {items.map((entry) => (
        <div key={entry.key} className="flex flex-wrap items-center gap-2 border-t py-2">
          <label className="flex min-w-0 flex-1 basis-40 items-start gap-2">
            <input
              type="checkbox"
              checked={entry.done}
              className="mt-1"
              onChange={() =>
                setItems((prev) =>
                  prev.map((i) => (i.key === entry.key ? { ...i, done: !i.done } : i)),
                )
              }
            />
            <span
              className={
                "whitespace-pre-wrap [overflow-wrap:anywhere] " +
                (entry.done ? "text-muted-foreground line-through" : "")
              }
            >
              {entry.brief}
            </span>
          </label>
          {entry.done ? (
            <button
              className={actionClass}
              type="button"
              onClick={() => setItems((prev) => prev.filter((i) => i.key !== entry.key))}
            >
              <T>Remove</T>
            </button>
          ) : (
            <>
              <DraftButton project={project} brief={entry.brief} />
              {project.machine.workflows &&
                project.machine.canOperate &&
                project.machine.canReadBriefs && <FeatureCommand project={project} entry={entry} />}
            </>
          )}
        </div>
      ))}
    </details>
  );
}
