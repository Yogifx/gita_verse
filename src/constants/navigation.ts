import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  FolderKanban,
  PenLine,
  Wand2,
  Images,
  Sparkles,
  Palette,
  Settings,
} from "lucide-react";

export type AppRoute = {
  id: string;
  label: string;
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

export const APP_NAV: AppRoute[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    title: "Dashboard",
    description: "Overview of your creative workspace.",
    icon: LayoutDashboard,
  },
  {
    id: "projects",
    label: "Knowledge Projects",
    href: "/projects",
    title: "Knowledge Projects",
    description: "Organize educational initiatives grounded in the Gita.",
    icon: FolderKanban,
  },
  {
    id: "studio",
    label: "Content Studio",
    href: "/content",
    title: "Content Studio",
    description: "Create, review, and manage your GitaVerse content pieces.",
    icon: PenLine,
  },
  {
    id: "auto-pipeline",
    label: "Auto Pipeline",
    href: "/studio/auto",
    title: "Auto Pipeline",
    description: "Batch-generate multi-format Gita content and background visuals automatically.",
    icon: Wand2,
  },
  {
    id: "assets",
    label: "Asset Library",
    href: "/assets",
    title: "Asset Library",
    description: "Media and reference assets for your projects.",
    icon: Images,
  },
  {
    id: "design-intelligence",
    label: "Design Intelligence",
    href: "/design-intelligence",
    title: "Design Intelligence",
    description: "Visual and pedagogical design guidance.",
    icon: Sparkles,
  },
  {
    id: "theme",
    label: "Theme Manager",
    href: "/theme",
    title: "Theme Manager",
    description: "Manage appearance and theme preferences.",
    icon: Palette,
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    title: "Settings",
    description: "Application preferences and account controls.",
    icon: Settings,
  },
];

export function getRouteByPathname(pathname: string): AppRoute | undefined {
  if (pathname === "/studio/auto" || pathname.startsWith("/studio/auto")) {
    return APP_NAV.find((route) => route.id === "auto-pipeline");
  }
  if (pathname === "/studio/create" || pathname.startsWith("/studio/create")) {
    const studio = APP_NAV.find((route) => route.id === "studio");
    if (studio) {
      return {
        ...studio,
        title: "Create Content",
        description: "Create a structured draft from a verified Bhagavad Gita verse.",
      };
    }
  }
  if (pathname === "/studio/review" || pathname.startsWith("/studio/review")) {
    const studio = APP_NAV.find((route) => route.id === "studio");
    if (studio) {
      return {
        ...studio,
        title: "Review Studio",
        description: "Review, edit, and approve generated content before publishing.",
      };
    }
  }
  if (pathname === "/studio/brief" || pathname.startsWith("/studio/brief")) {
    const studio = APP_NAV.find((route) => route.id === "studio");
    if (studio) {
      return {
        ...studio,
        title: "Content Brief",
        description: "Capture intent for one piece of content from a verified verse.",
      };
    }
  }
  if (pathname === "/studio" || pathname.startsWith("/studio/")) {
    const studio = APP_NAV.find((route) => route.id === "studio");
    if (studio) {
      return {
        ...studio,
        title: "Creative Workspace",
        description: "Draft and refine GitaVerse content in the authoring editor.",
      };
    }
  }
  return APP_NAV.find(
    (route) => pathname === route.href || pathname.startsWith(`${route.href}/`),
  );
}

export const APP_VERSION = "0.1.0";
export const APP_NAME = "GitaVerse";
