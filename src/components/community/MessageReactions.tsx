import { motion, useReducedMotion } from 'framer-motion';
import type { RefObject } from 'react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface MessageReactionsProps {
  anchor: RefObject<HTMLDivElement>;
  messageId: string;
  isOwn: boolean;
  showPicker: boolean;
  onPickerClose: () => void;
  onReactionAdd?: (messageId: string, emoji: string) => void;
  reactions?: { emoji: string; count: number; hasReacted: boolean }[];
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🎉', '🔥', '👏'];

export function MessageReactions({
  anchor,
  messageId,
  isOwn,
  showPicker,
  onPickerClose,
  onReactionAdd,
  reactions = [],
}: MessageReactionsProps) {
  const reduceMotion = useReducedMotion();
  const handleReaction = (emoji: string) => {
    onReactionAdd?.(messageId, emoji);
    onPickerClose();
  };

  return (
    <>
      {/* Anchor to the bubble, outside the chat's scrolling and clipping layers. */}
      {showPicker && (
        <Popover open onOpenChange={open => { if (!open) onPickerClose(); }}>
          <PopoverAnchor virtualRef={anchor} />
          <PopoverContent
            side="top"
            align={isOwn ? "end" : "start"}
            aria-label="Choose a reaction"
            className="reaction-picker"
            onEscapeKeyDown={() => anchor.current?.focus({ preventScroll: true })}
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
              const index = buttons.findIndex(button => button === document.activeElement);
              const step = event.key === "ArrowRight" ? 1 : -1;
              buttons[(index + step + buttons.length) % buttons.length]?.focus();
            }}
          >
            {QUICK_EMOJIS.map(emoji => (
              <motion.button
                key={emoji}
                type="button"
                whileHover={reduceMotion ? undefined : { scale: 1.12 }}
                whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                onClick={() => handleReaction(emoji)}
                className="grid h-11 min-w-0 flex-1 place-items-center rounded-full text-lg hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-primary/20"
                aria-label={`React with ${emoji}`}
                aria-pressed={reactions.some(r => r.emoji === emoji && r.hasReacted)}
              >
                {emoji}
              </motion.button>
            ))}
          </PopoverContent>
        </Popover>
      )}

      {/* Reaction Pills */}
      {reactions.length > 0 && (
        <div className={cn('flex flex-wrap gap-1 mt-1', isOwn && 'justify-end')}>
          {reactions.map((reaction) => (
            <motion.button
              key={reaction.emoji}
              type="button"
              initial={reduceMotion ? false : { scale: 0.9 }}
              animate={{ scale: 1 }}
              whileHover={reduceMotion ? undefined : { scale: 1.05 }}
              whileTap={reduceMotion ? undefined : { scale: 0.95 }}
              onClick={() => handleReaction(reaction.emoji)}
              aria-label={`${reaction.hasReacted ? 'Remove' : 'Add'} ${reaction.emoji} reaction, ${reaction.count} total`}
              className={cn(
                'inline-flex min-h-8 items-center gap-1 rounded-full px-2 py-1 text-xs',
                'bg-muted/50 hover:bg-muted transition-colors',
                reaction.hasReacted && 'ring-1 ring-primary/30 bg-primary/10'
              )}
            >
              <span>{reaction.emoji}</span>
              <span className="text-muted-foreground">{reaction.count}</span>
            </motion.button>
          ))}
        </div>
      )}

    </>
  );
}
