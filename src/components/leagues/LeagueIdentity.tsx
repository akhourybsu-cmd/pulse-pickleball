import type { ReactNode } from "react";
import { VenueBrandMark } from "@/components/venue/VenueBrandMark";
import { VenueCoverImage } from "@/components/venue/VenueCoverImage";
import { leagueIdentity, type LeagueBrand } from "@/lib/leagues/branding";
import { LEAGUE_TYPE_META } from "@/lib/leagues/typeMeta";
import type { League, LeagueType } from "@/lib/leagues/types";
import "./leagueIdentity.css";

// Each format gets a court marking that also works as a compact card motif.
const markings: Record<LeagueType, string> = {
  singles: "M148 -10H220L154 78H192L72 198L115 107H71Z",
  doubles: "M-15 180L100 0H162L47 180ZM67 180L182 0H244L129 180Z",
  team: "M55 -10L153 67L250 -10V46L153 122L55 46ZM55 71L153 148L250 71V93L153 170L55 93Z",
  flex: "M-40 175Q97 169 155 72T304 -45V21Q246 18 200 96T-40 212Z",
  ladder: "M37 163L67 125H246L216 163ZM71 111L101 73H280L250 111ZM105 59L135 21H314L284 59Z",
};

function LeagueArtwork({ type, branding }: { type: LeagueType; branding: LeagueBrand }) {
  return (
    <div aria-hidden className="league-art">
      <svg className="league-court" viewBox="0 0 260 180" fill="none">
        <path d={markings[type]} fill="currentColor" opacity=".34" />
        <path d="M-60 156L244 -36M-42 200L286 -7M56 -20L200 210M-10 50L84 205M0 125L236 -24" stroke="white" strokeOpacity=".27" strokeWidth="1.5" />
        <path d="M0 143Q99 26 137 130Q162 86 204 88" stroke="currentColor" strokeOpacity=".88" strokeWidth="2" strokeDasharray="5 6" />
        <g className="league-ball">
          <circle cx="210" cy="88" r="21" fill="currentColor" stroke="white" strokeOpacity=".54" strokeWidth="1.5" />
          <path d="M195 74A21 21 0 0 0 225 103Q202 110 195 74" fill="white" fillOpacity=".55" />
          <g fill="var(--league-header)">
            <circle cx="210" cy="88" r="4.4" />
            <ellipse cx="210" cy="74" rx="4" ry="2.7" />
            <ellipse cx="210" cy="102" rx="4" ry="2.7" />
            {[30, 150, 210, 330].map(angle => (
              <ellipse key={angle} cx="224" cy="88" rx="2.7" ry="4" transform={`rotate(${angle} 210 88)`} />
            ))}
          </g>
        </g>
      </svg>
      <VenueCoverImage src={branding.cover_url} crop={branding.cover_crop} />
    </div>
  );
}

interface BannerProps {
  league: Pick<League, "id" | "name" | "league_type" | "branding">;
  variant?: "page" | "ticket" | "invitation" | "preview";
  toolbar?: ReactNode;
  status?: League["status"];
  context?: string;
  stats?: ReactNode;
  children?: ReactNode;
}

/** Sits inside the same scoped palette as the rest of the league or ticket. */
export function LeagueDetailBanner({ league, variant = "page", toolbar, status, context, stats, children }: BannerProps) {
  const brand = leagueIdentity(league);
  const { label, icon: Icon } = LEAGUE_TYPE_META[league.league_type];
  const Heading = variant === "preview" ? "h3" : variant === "ticket" ? "h2" : "h1";
  const Frame = variant === "page" ? "header" : "div";
  return (
    <Frame className={`league-face league-face--${variant}${league.name.length > 44 ? " league-face--long" : ""}${variant === "page" ? " pulse-band detail-masthead" : ""}`}>
      <LeagueArtwork type={league.league_type} branding={brand} />
      {toolbar}
      <div className="league-face-body">
        <div className="min-w-0 flex-1">
          <div className="league-heading">
            <LeagueBrandMark name={league.name} branding={brand} className="league-crest" />
            <div className="min-w-0">
              <div className="league-format">
                <span className="inline-flex items-center gap-1.5"><Icon size={14} aria-hidden />{label}</span>
                {context && <span className="league-context">{context}</span>}
                {status && <span className="league-state" data-active={status === "active"}>{status}</span>}
              </div>
              <Heading className="font-display">{league.name}</Heading>
            </div>
          </div>
          {children}
        </div>
        {stats}
      </div>
    </Frame>
  );
}

export function LeagueBrandMark({
  name,
  branding,
  className,
}: {
  name: string;
  branding?: LeagueBrand | null;
  className?: string;
}) {
  return (
    <VenueBrandMark
      name={name.replace(/(?:^|\s)[·•|–—-](?=\s|$)/gu, " ").trim() || name}
      logoUrl={branding?.logo_url}
      logoCrop={branding?.logo_crop}
      logoShape={branding?.logo_shape ?? "square"}
      logoImageFit={branding?.logo_fit ?? "cover"}
      logoBackgroundColor={branding?.primary_color ?? "#c9962f"}
      className={className}
    />
  );
}

export function LeagueCover({ branding }: { branding?: LeagueBrand | null }) {
  if (!branding?.cover_url) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <VenueCoverImage src={branding.cover_url} crop={branding.cover_crop} />
      <div className="absolute inset-0 bg-black/75" />
    </div>
  );
}
