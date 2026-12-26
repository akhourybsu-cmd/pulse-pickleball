import { MessageCircle, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { returnContextState } from '@/lib/navigation/returnContext';
import { CourtArtwork } from '@/components/layout/CourtArtwork';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

export interface MemberActionTarget {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  rating: number | null;
}

interface MemberActionSheetProps {
  target: MemberActionTarget | null;
  onClose: () => void;
  onMessage: (userId: string) => void;
  canMessage?: boolean;
}

const row = 'pulse-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring active:bg-muted';

export function MemberActionSheet({ target, onClose, onMessage, canMessage = true }: MemberActionSheetProps) {
  const location = useLocation();
  const open = target != null;

  const initials = (target?.displayName ?? 'U')
    .split(/\s+/)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <Sheet open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <SheetContent side="bottom" className="menu-panel mx-auto flex max-h-[90dvh] max-w-md flex-col rounded-t-3xl p-0">
        <SheetHeader className="menu-band">
          <CourtArtwork />
          <div className="flex items-center gap-3">
            <Avatar className="h-12 w-12">
              <AvatarImage src={target?.avatarUrl ?? undefined} alt="" />
              <AvatarFallback className="bg-amber-300 font-semibold text-slate-950">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <SheetTitle className="line-clamp-2 break-words">{target?.displayName}</SheetTitle>
              <SheetDescription className="sr-only">Community member actions</SheetDescription>
              {target?.rating != null && (
                <Badge variant="outline" className="mt-1 border-white/30 bg-white/10 text-xs text-white">
                  {target.rating.toFixed(2)} rating
                </Badge>
              )}
            </div>
          </div>
        </SheetHeader>
        {target && (
          <div className="min-h-0 space-y-1 overflow-y-auto overscroll-contain p-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {canMessage && (
              <button type="button" className={row} onClick={() => { onMessage(target.userId); onClose(); }}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-300 text-slate-950"><MessageCircle aria-hidden className="h-[18px] w-[18px]" /></span>
                <span className="text-sm font-semibold">Message in PULSE</span>
              </button>
            )}
            <Link
              to={`/profile/${target.userId}`}
              state={returnContextState(location, 'Community members')}
              onClick={onClose}
              className={row}
            >
              <span className="play-menu-icon"><User aria-hidden /></span>
              <span className="text-sm font-semibold">View profile
                <span className="block text-xs font-normal text-muted-foreground">Stats, rating and recent matches</span>
              </span>
            </Link>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
