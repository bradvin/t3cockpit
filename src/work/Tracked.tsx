import { randomUUID } from "~/lib/utils";
import { FeatureCommand } from "./FeatureCommand";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Checkbox } from "~/components/ui/checkbox";
import { ActivityRow } from "../portfolio/ActivityRow";
import { ListChecksIcon } from "lucide-react";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { copyKey } from "../portfolio/preferences";
import type { Project } from "../portfolio/projects";
import { DraftButton } from "./Actions";

const item = Schema.Struct({ key: Schema.String, brief: Schema.String, done: Schema.Boolean });
const list = Schema.Array(item);
export function Tracked({
  project,
  value,
  setValue,
}: {
  project: Project;
  value: string;
  setValue: (value: string) => void;
}) {
  const gt = useGT();
  const [items, setItems] = useLocalStorage("t3cockpit:work:v1:" + copyKey(project), [], list);
  const open = items.filter((i) => !i.done);
  return (
    <ActivityRow title={gt`Tracked work`} icon={ListChecksIcon} status={open.length}>
      <p className="mb-2">
        <T>Stored on this device. Tracking starts no thread. Keep secrets out of briefs.</T>
      </p>
      <form
        className="mb-2 flex flex-col items-end gap-2"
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
        <Textarea
          size="sm"
          aria-label={gt`Work brief`}
          rows={2}
          maxLength={10000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={gt`Add a task or issue URL`}
        />
        <Button size="compact" variant="outline" disabled={!value.trim()} type="submit">
          <T>Track</T>
        </Button>
      </form>
      {items.map((entry) => (
        <div key={entry.key} className="flex flex-wrap items-center gap-2 border-t py-2">
          <label className="flex min-w-0 flex-1 basis-40 items-start gap-2 text-foreground">
            <Checkbox
              checked={entry.done}
              className="mt-1"
              onCheckedChange={() =>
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
            <Button
              size="compact"
              variant="ghost-destructive"
              type="button"
              onClick={() => setItems((prev) => prev.filter((i) => i.key !== entry.key))}
            >
              <T>Remove</T>
            </Button>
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
    </ActivityRow>
  );
}
