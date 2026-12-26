import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useGT } from "gt-react";
import { ArrowDownUpIcon, GripVerticalIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "~/components/ui/menu";
import type { ProjectGroup } from "./projects";
import { sidebarSortModes, type SidebarSortMode } from "./sidebarSort";

export function SidebarProjectSort({
  mode,
  onChange,
}: {
  mode: SidebarSortMode;
  onChange: (mode: SidebarSortMode) => void;
}) {
  const gt = useGT();
  const labels = {
    priority: gt`Priority`,
    az: gt`Name A–Z`,
    za: gt`Name Z–A`,
    recent: gt`Recent activity`,
    starred: gt`Starred first`,
    manual: gt`Manual`,
  };
  return (
    <Menu>
      <MenuTrigger
        aria-label={gt`Sort projects by ${{ mode: labels[mode] }}`}
        render={<Button variant="ghost-muted" size="compact" />}
        className="ml-auto min-w-0 shrink"
      >
        <ArrowDownUpIcon aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{labels[mode]}</span>
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuRadioGroup value={mode} onValueChange={onChange}>
          {sidebarSortModes.map((value) => (
            <MenuRadioItem key={value} value={value} closeOnClick>
              <span className="flex items-center justify-between gap-3">
                {labels[value]}
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

function DraggableProject({ group, children }: { group: ProjectGroup; children: ReactNode }) {
  const gt = useGT();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: group.key });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={
        isDragging
          ? "relative z-10 flex items-center rounded-lg bg-sidebar shadow-md"
          : "flex items-center"
      }
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={gt`Reorder ${{ project: group.title }}`}
        className="flex h-10 w-6 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring active:cursor-grabbing"
      >
        <GripVerticalIcon aria-hidden className="size-4" />
      </button>
      {children}
    </div>
  );
}

export function ManualProjectList({
  groups,
  onMove,
  children,
}: {
  groups: ProjectGroup[];
  onMove: (from: string, to: string) => void;
  children: (group: ProjectGroup) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) onMove(String(active.id), String(over.id));
      }}
    >
      <SortableContext
        items={groups.map((group) => group.key)}
        strategy={verticalListSortingStrategy}
      >
        {groups.map((group) => (
          <DraggableProject key={group.key} group={group}>
            {children(group)}
          </DraggableProject>
        ))}
      </SortableContext>
    </DndContext>
  );
}
