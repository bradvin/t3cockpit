import { Link, useLocation } from "@tanstack/react-router";
import { T } from "gt-react";
import { ChevronRightIcon, GaugeIcon } from "lucide-react";
import { useSidebarMobile } from "~/components/ui/sidebar";
import { cn } from "~/lib/utils";

export function CockpitNavigation() {
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const active = useLocation({ select: (location) => /^\/cockpit\/?$/.test(location.pathname) });
  return (
    <Link
      to="/cockpit"
      search={{}}
      aria-current={active ? "page" : undefined}
      onClick={() => {
        if (isMobile) setOpenMobile(false);
      }}
      className={cn(
        "mb-1 flex h-9 shrink-0 items-center gap-2 rounded-md px-2 text-sm font-medium text-sidebar-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        active
          ? "bg-info/16 dark:bg-info/24"
          : "bg-info/7 hover:bg-info/12 dark:bg-info/12 dark:hover:bg-info/20",
      )}
    >
      <GaugeIcon aria-hidden className="size-4 text-info-foreground" />
      <T>Cockpit</T>
      <ChevronRightIcon aria-hidden className="ml-auto size-3.5 text-sidebar-muted-foreground" />
    </Link>
  );
}
