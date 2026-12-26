import { useGT } from "gt-react";
import { SquareMenuIcon } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";
import { ChatCanvas } from "~/components/chat/ChatCanvas";
import { useChatCanvas } from "~/components/chat/ChatCanvasContext";
import { createChatCanvasStore } from "~/components/chat/canvasStore";
import { ThreadDetailsCardFrame } from "~/components/chat/ThreadDetailsCard";
import { WorkspaceTitlebarControls } from "~/components/chat/PanelLayoutControls";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Toggle } from "~/components/ui/toggle";
import { workspaceAreaProps } from "~/lib/workspaceFocus";

type ProjectContent = {
  titlebarRef: RefObject<HTMLDivElement | null>;
  activity: ReactNode;
  children: ReactNode;
};

export function ProjectCanvas(props: ProjectContent) {
  const [store] = useState(createChatCanvasStore);
  const [inline, setInline] = useState(true);
  return (
    <ChatCanvas
      store={store}
      threadRef={null}
      standaloneDetails={inline}
      preview={null}
      composerOverlayElement={null}
      rightPanelOpen={false}
    >
      <ProjectLane {...props} inline={inline} setInline={setInline} />
    </ChatCanvas>
  );
}

function ProjectLane({
  titlebarRef,
  activity,
  children,
  inline,
  setInline,
}: ProjectContent & { inline: boolean; setInline: (open: boolean) => void }) {
  const gt = useGT();
  const placement = useChatCanvas()?.detailsCardPlacement;
  const [popup, setPopup] = useState(false);
  const label = gt`Project activity`;
  const toggle = (
    <Toggle
      variant="ghost"
      size="sm"
      aria-label={label}
      pressed={placement ? inline : popup}
      onPressedChange={placement ? setInline : undefined}
    >
      <SquareMenuIcon aria-hidden className="size-4" />
    </Toggle>
  );
  const card = (
    <ThreadDetailsCardFrame height={placement?.height}>
      <div>{activity}</div>
    </ThreadDetailsCardFrame>
  );
  return (
    <Popover open={!placement && popup} onOpenChange={setPopup}>
      <WorkspaceTitlebarControls
        showMaximizeControl={false}
        rightPanelOpen={false}
        animationsActive={false}
        maximized={false}
        onToggleMaximized={() => {}}
        maximizeShortcutLabel={null}
      >
        <SharedTooltipTrigger
          label={label}
          side="bottom"
          render={<span className="flex shrink-0" />}
        >
          {placement ? toggle : <PopoverTrigger render={toggle} />}
        </SharedTooltipTrigger>
      </WorkspaceTitlebarControls>
      <div className="chat-composer-lane scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
        <div className="@container mx-auto w-full max-w-(--chat-content-max-width) py-5 sm:py-7">
          {children}
        </div>
      </div>
      {placement ? (
        <aside
          {...workspaceAreaProps("details", 3)}
          aria-label={label}
          hidden={!inline}
          className="absolute z-20"
          style={{
            top: placement.y,
            right: placement.right,
            width: placement.width,
            maxHeight: placement.height,
          }}
          data-thread-details-panel="inline"
        >
          {card}
        </aside>
      ) : (
        <PopoverPopup
          anchor={titlebarRef}
          alignOffset={4}
          align="end"
          variant="panel"
          padding="none"
          aria-label={label}
          keepMounted
        >
          <div data-thread-details-panel="popover">{card}</div>
        </PopoverPopup>
      )}
    </Popover>
  );
}
