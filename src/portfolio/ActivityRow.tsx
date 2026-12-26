import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ThreadDetailsControl } from "~/components/chat/ThreadDetailsControl";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "~/components/chat/threadDetailsPanelStyles";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "~/components/ui/collapsible";

export function ActivityRow({
  icon: Icon,
  title,
  status,
  keepMounted = true,
  children,
}: {
  icon: LucideIcon;
  title: string;
  status: ReactNode;
  keepMounted?: boolean;
  children: ReactNode;
}) {
  return (
    <Collapsible>
      <CollapsibleTrigger render={<ThreadDetailsControl className="group max-sm:min-h-11" />}>
        <Icon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
        <span className={THREAD_DETAILS_PANEL_LABEL_CLASS}>{title}</span>
        <span className="ml-auto text-xs font-normal text-muted-foreground">{status}</span>
        <ChevronRightIcon
          aria-hidden
          className="size-3.5 text-muted-foreground group-aria-expanded:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel keepMounted={keepMounted}>
        <div className="px-2.5 py-2 text-xs text-muted-foreground">{children}</div>
      </CollapsiblePanel>
    </Collapsible>
  );
}
