import rawConfig from "../../projects.json";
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

export interface ProjectConfigFile {
  projects: ProjectMeta[];
}

const DEFAULT_ACCENTS = [
  "#38bdf8",
  "#34d399",
  "#a78bfa",
  "#fb923c",
  "#818cf8",
  "#22d3ee",
  "#f59e0b",
  "#4ade80",
];

function normalizeProjectList(raw: unknown): ProjectMeta[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && "projects" in raw && Array.isArray((raw as { projects: unknown }).projects)
      ? (raw as { projects: unknown[] }).projects
      : [];

  const out: ProjectMeta[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    const slug = typeof item.slug === "string" ? item.slug.trim().toLowerCase() : "";
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!slug || !id || !name) continue;

    const accent =
      typeof item.accent === "string" && item.accent.trim()
        ? item.accent.trim()
        : DEFAULT_ACCENTS[i % DEFAULT_ACCENTS.length];
    const iconUrl =
      typeof item.iconUrl === "string" && item.iconUrl.trim() ? item.iconUrl.trim() : undefined;
    const group =
      typeof item.group === "string" && item.group.trim() ? item.group.trim().toLowerCase() : undefined;

    let products: Record<string, string> | undefined;
    if (item.products && typeof item.products === "object" && !Array.isArray(item.products)) {
      products = {};
      for (const [k, v] of Object.entries(item.products as Record<string, unknown>)) {
        if (typeof v === "string" && v.trim()) {
          products[k] = v.trim();
        }
      }
    }

    out.push({ slug, id, name, iconUrl, accent, group, products });
  }
  return out;
}

const BUNDLED_PROJECTS: readonly ProjectMeta[] = normalizeProjectList(rawConfig);

export function resolveProjects(env?: Pick<Env, "PROJECTS_JSON">): readonly ProjectMeta[] {
  const raw = env?.PROJECTS_JSON?.trim();
  if (raw) {
    try {
      const parsed = normalizeProjectList(JSON.parse(raw));
      if (parsed.length > 0) return parsed;
    } catch {
      // Fall back to bundled projects.json if PROJECTS_JSON is invalid
    }
  }
  return BUNDLED_PROJECTS;
}

export function getProjectBySlug(
  slug: string,
  projects: readonly ProjectMeta[] = BUNDLED_PROJECTS,
): ProjectMeta | undefined {
  const clean = slug.trim().toLowerCase();
  return projects.find((p) => p.slug.toLowerCase() === clean);
}

export function getProjectGroups(projects: readonly ProjectMeta[]): string[] {
  const groups = new Set<string>();
  for (const p of projects) {
    if (p.group) groups.add(p.group);
  }
  return Array.from(groups);
}

export function matchesProjectFilter(
  projectSlug: string,
  filterValue: string,
  projects: readonly ProjectMeta[],
): boolean {
  const clean = filterValue.trim().toLowerCase();
  if (!clean || clean === "all") return true;
  if (clean.startsWith("group:")) {
    const targetGroup = clean.slice("group:".length);
    const meta = getProjectBySlug(projectSlug, projects);
    return meta?.group === targetGroup;
  }
  return projectSlug.toLowerCase() === clean;
}

export function formatProductName(
  productId: string | null | undefined,
  projectNameOrMeta?: string | ProjectMeta,
  projects: readonly ProjectMeta[] = BUNDLED_PROJECTS,
): string {
  const projectMeta =
    typeof projectNameOrMeta === "object" && projectNameOrMeta !== null
      ? projectNameOrMeta
      : undefined;
  const projectName = projectMeta ? projectMeta.name : projectNameOrMeta;

  if (!productId) {
    return projectName ? `${projectName} Pro` : "Unknown Product";
  }

  const lower = productId.toLowerCase();

  // Check explicit project product map first, then all configured projects
  if (projectMeta?.products) {
    const exact = projectMeta.products[productId] || projectMeta.products[lower];
    if (exact) return exact;
  }
  for (const p of projects) {
    if (!p.products) continue;
    const exact = p.products[productId] || p.products[lower];
    if (exact) return exact;
  }

  if (lower === "monthly") return projectName ? `${projectName} Monthly` : "Monthly";
  if (lower === "yearly" || lower === "annual") return projectName ? `${projectName} Yearly` : "Yearly";
  if (lower === "lifetime") return projectName ? `${projectName} Lifetime` : "Lifetime";

  // Smart fallback for reverse-DNS SKUs like com.example.app.pro.lifetime
  const parts = productId.split(/[._-]+/).filter(Boolean);
  const tail = parts
    .slice(-2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  if (projectName && tail.length > 0) {
    return `${projectName} ${tail.join(" ")}`;
  }
  return productId;
}

export function estimateTrialConversionUsd(
  productId: string | null,
  avgPaidUsd: number | null,
  defaultFallbackUsd = 9.99,
): number {
  if (typeof avgPaidUsd === "number" && Number.isFinite(avgPaidUsd) && avgPaidUsd > 0) {
    return Math.round(avgPaidUsd * 100) / 100;
  }
  const sku = (productId || "").toLowerCase();
  const digits = sku.match(/(?:annual|yearly|monthly)(\d{3,4})$/);
  if (digits) {
    return Math.round(Number(digits[1])) / 100;
  }
  return defaultFallbackUsd;
}
