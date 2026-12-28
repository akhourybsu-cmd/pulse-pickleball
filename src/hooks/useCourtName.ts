import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only a lookup for the current event can populate its location field. */
export function useCourtName(location: string | null | undefined): string | null {
  const id = location && UUID_REGEX.test(location) ? location : null;
  const [court, setCourt] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const resolve = async () => {
      let name = id;
      try {
        const { data } = await supabase.from("courts").select("name")
          .eq("id", id).abortSignal(controller.signal).single();
        name = data?.name || id;
      } catch {
        // Keep the saved location when a court cannot be resolved.
      }
      if (!controller.signal.aborted) setCourt({ id, name });
    };
    void resolve();
    return () => controller.abort();
  }, [id]);

  if (!id) return location || null;
  return court?.id === id ? court.name : null;
}
