type Project = {
  environmentId: string;
  projectId: string;
  name: string;
  environmentName: string;
};

export function CockpitHome({ projects }: { projects: readonly Project[] }) {
  return (
    <section aria-labelledby="cockpit-title">
      <h1 id="cockpit-title">t3cockpit</h1>
      <h2>Projects</h2>
      {projects.length === 0 ? (
        <p>No projects to show.</p>
      ) : (
        <ul>
          {projects.map((project) => (
            <li key={JSON.stringify([project.environmentId, project.projectId])}>
              {project.name} · {project.environmentName}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
