import { useCallback, useState } from "react";

/** Keep the selected record in the dialog while Radix runs the exit.
 * Only the open selection can be used for actions. */
export function useDialogSelection<T>() {
  const [state, setState] = useState<{ value: T; open: boolean } | null>(null);
  const select = useCallback((value: T | null) => {
    if (value !== null) setState({ value, open: true });
    else setState(current => current && { ...current, open: false });
  }, []);
  function afterClose() {
    setState(current => current?.open ? current : null);
  }
  return {
    selected: state?.open ? state.value : null,
    displayed: state?.value ?? null,
    select,
    afterClose,
  };
}
