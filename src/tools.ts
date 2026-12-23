// ==========================================================
// Tool registry: the ONE place that lists every tool.
// Home grid, deep links (/t/<id>), and analytics all read from here.
// New episode = new folder in src/tools/<id>/ + one entry below + its strings in strings/ar.ts.
// ==========================================================
import type { ComponentType } from "preact";
import { ar } from "./strings/ar";
import type { IconId } from "./components/ToolIcon";

export interface ToolProps {
  tool: ToolDef;
}

export interface ToolDef {
  id: string;
  icon: IconId;
  titleAr: string;
  shortAr: string;
  promiseAr?: string;
  episode?: number;
  /** leave empty: the 2 newest episodes get the "جديد" stamp automatically */
  isNew?: boolean;
  colabUrl?: string;
  /** "soon" = shows on the home grid but isn't rebuilt in the new app yet */
  status: "ready" | "soon";
  /** gets the big premium card on the home page instead of a tile */
  featured?: boolean;
  load?: () => Promise<{ default: ComponentType<ToolProps> }>;
}

export const TOOLS: ToolDef[] = [
  // newest first: they lead the home grid
  {
    id: "invoice",
    icon: "invoice",
    titleAr: ar.invoice.title,
    shortAr: ar.invoice.short,
    promiseAr: ar.invoice.promise,
    episode: 17,
    isNew: true,
    colabUrl: "",
    status: "ready",
    featured: true,
    load: () => import("./tools/invoice"),
  },
  {
    id: "wrapped",
    icon: "wrapped",
    titleAr: ar.wrapped.title,
    shortAr: ar.wrapped.short,
    promiseAr: ar.wrapped.promise,
    episode: 14,
    isNew: true,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/wrapped"),
  },
  {
    id: "jamaeya",
    icon: "jamaeya",
    titleAr: ar.jamaeya.title,
    shortAr: ar.jamaeya.short,
    promiseAr: ar.jamaeya.promise,
    episode: 10,
    isNew: true,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/jamaeya"),
  },
  {
    id: "followback",
    icon: "followback",
    titleAr: ar.followback.title,
    shortAr: ar.followback.short,
    promiseAr: ar.followback.promise,
    episode: 9,
    isNew: true,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/followback"),
  },
  {
    id: "whatsapp",
    icon: "whatsapp",
    titleAr: ar.whatsapp.title,
    shortAr: ar.whatsapp.short,
    promiseAr: ar.whatsapp.promise,
    episode: 8,
    isNew: true,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/whatsapp"),
  },
  {
    id: "split",
    icon: "split",
    titleAr: ar.split.title,
    shortAr: ar.split.short,
    promiseAr: ar.split.promise,
    episode: 7,
    isNew: true,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/split"),
  },
  {
    id: "pdf",
    icon: "pdf",
    titleAr: ar.pdf.title,
    shortAr: ar.pdf.short,
    promiseAr: ar.pdf.promise,
    episode: 6,
    isNew: false,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/pdf"),
  },
  {
    id: "photos",
    icon: "photos",
    titleAr: ar.photos.title,
    shortAr: ar.photos.short,
    promiseAr: ar.photos.promise,
    episode: 5,
    isNew: false,
    colabUrl: "",
    status: "ready",
    load: () => import("./tools/photos"),
  },
  {
    id: "merge",
    icon: "merge",
    titleAr: ar.merge.title,
    shortAr: ar.merge.short,
    promiseAr: ar.merge.promise,
    episode: 4,
    colabUrl: "https://colab.research.google.com/drive/1CBwxIH6ZHr-P_nOcNWd7dyMgPCNfRneh",
    status: "ready",
    load: () => import("./tools/merge"),
  },
];

export const toolRoute = (id: string) => `/t/${id}`;
export const findTool = (id: string) => TOOLS.find((t) => t.id === id);

/** "جديد" stamp: explicit isNew wins, otherwise the two newest episodes. */
export function isNewTool(tool: ToolDef): boolean {
  if (tool.isNew !== undefined) return tool.isNew;
  const newest = TOOLS.map((t) => t.episode ?? 0)
    .sort((a, b) => b - a)
    .slice(0, 2);
  return !!tool.episode && newest.includes(tool.episode);
}
