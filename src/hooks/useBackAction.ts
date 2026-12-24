import { useLayoutEffect } from 'react';
import { registerBackAction } from '@/lib/navigation/backActions';

/** Back traverses the current task before leaving its route. */
export function useBackAction(action?: () => void) {
  useLayoutEffect(() => action ? registerBackAction(action) : undefined, [action]);
}
