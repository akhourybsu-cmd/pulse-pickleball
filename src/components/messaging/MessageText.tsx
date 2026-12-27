import { Link, useLocation } from "react-router-dom";
import { ArrowRight, UsersRound } from "lucide-react";
import { circleInvitePath, circleTokenFromUrl } from "@/lib/social/circleInvite";
import { returnContextState } from "@/lib/navigation/returnContext";

const urlPattern = /(https?:\/\/[^\s<>"']+)/gi;

// Keep group and direct chat links consistent. Only PULSE invite URLs may
// use the in-app join action. External links still show their actual address.
export function MessageText({ content }: { content: string }) {
  const parts = content.split(urlPattern);
  if (parts.length === 1) return <>{content}</>;
  return <>{parts.map((part, index) => {
    if (index % 2 === 0) return part;
    const url = part.replace(/[.,!;)]+$/, "");
    const token = circleTokenFromUrl(url);
    if (token) return <CircleLink key={index} token={token} suffix={part.slice(url.length)} />;
    return <a key={index} href={part} target="_blank" rel="noopener noreferrer"
      className="break-all underline underline-offset-2" onClick={event => event.stopPropagation()}>{part}</a>;
  })}</>;
}

function CircleLink({ token, suffix }: { token: string; suffix: string }) {
  const location = useLocation();
  return <><Link to={circleInvitePath(token)} state={returnContextState(location, "Chat")}
    className="pulse-press my-0.5 inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-current/25 bg-black/5 px-3 py-2 text-sm font-semibold leading-tight"
    onClick={event => event.stopPropagation()}>
    <UsersRound className="h-4 w-4 shrink-0" aria-hidden />View circle invite
    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
  </Link>{suffix}</>;
}
