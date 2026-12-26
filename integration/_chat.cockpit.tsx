import { createFileRoute } from "@tanstack/react-router";

import { useCockpit } from "../cockpit/native/useCockpit";
import { CockpitHome } from "../cockpit/portfolio/CockpitHome";
import { cockpitSearch } from "../cockpit/portfolio/projects";

export const Route = createFileRoute("/_chat/cockpit")({
  validateSearch: cockpitSearch,
  component: CockpitRoute,
});

function CockpitRoute() {
  const search = Route.useSearch();
  const inventory = useCockpit();
  return <CockpitHome inventory={inventory} search={search} />;
}
