import { CalendarDays, GraduationCap, Sparkles, Target, Trophy, Users } from 'lucide-react';

export const EVENT_ICONS: Record<string, typeof Users> = {
  open_play: Users, clinic: GraduationCap, practice: Target, round_robin: Trophy,
  social: Sparkles, other: CalendarDays, league: Trophy,
};
