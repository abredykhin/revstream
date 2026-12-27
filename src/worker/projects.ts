import type { Env } from "./env";

export interface ProjectMeta {
  slug: string;
  id: string;
  name: string;
  iconUrl?: string;
  accent: string;
  group?: string;
  products?: Record<string, string>;
}

const DEFAULT_PROJECTS: readonly ProjectMeta[] = [
  {
    slug: "acme-app",
    id: "proj_example_01",
    name: "Acme App",
    accent: "#38bdf8",
    products: {
      "com.example.acme.pro.yearly": "Acme Pro Yearly",
      "com.example.acme.pro.lifetime": "Acme Pro Lifetime",
    },
  },
];

export function resolveProjects(env?: Pick<Env, "PROJECTS_JSON">): readonly ProjectMeta[] {
  const raw = env?.PROJECTS_JSON?.trim();
  if (!raw) return DEFAULT_PROJECTS;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter(
        (p): p is ProjectMeta =>
          Boolean(p && typeof p.slug === "string" && typeof p.id === "string" && typeof p.name === "string"),
      );
    }
  } catch {
    // Fall back to default placeholder config if PROJECTS_JSON is malformed
  }
  return DEFAULT_PROJECTS;
}

export function getProjectBySlug(
  slug: string,
  projects: readonly ProjectMeta[] = DEFAULT_PROJECTS,
): ProjectMeta | undefined {
  const clean = slug.trim().toLowerCase();
  return projects.find((p) => p.slug.toLowerCase() === clean);
}
