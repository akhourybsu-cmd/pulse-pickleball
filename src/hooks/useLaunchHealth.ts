import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthState } from '@/hooks/useAuthState';

export function useLaunchHealth(summary = false) {
  const { user } = useAuthState();
  return useQuery({
    queryKey: ['admin-launch-health', user?.id, summary],
    enabled: !!user?.id,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('admin_launch_health', { p_summary: summary }).abortSignal(signal);
      if (error || !data) throw new Error('Unable to load launch health');
      return data;
    },
    refetchInterval: summary ? 60_000 : false,
    retry: 1, gcTime: 0,
  });
}
