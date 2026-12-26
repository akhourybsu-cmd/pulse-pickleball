import type { LucideIcon } from "lucide-react";
import { CourtArtwork } from "./CourtArtwork";

interface Props {
  title: string;
  section: string;
  description?: string;
  icon: LucideIcon;
}

export function WorkspaceHeading({ title, section, description, icon: Icon }: Props) {
  return (
    <div className="workspace-heading">
      <span className="workspace-emblem" aria-hidden>
        <CourtArtwork />
        <Icon />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted-foreground">{section}</p>
        <h1 className="mt-1 font-display text-2xl font-bold leading-tight tracking-tight sm:text-[28px]">{title}</h1>
      </div>
      {description && description !== title && <p className="col-span-full max-w-2xl text-sm leading-relaxed text-muted-foreground sm:col-start-2">{description}</p>}
    </div>
  );
}
