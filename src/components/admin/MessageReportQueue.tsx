import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { useAuthState } from '@/hooks/useAuthState';

export function MessageReportQueue() {
  const { user } = useAuthState();
  const active = useRef(false);
  const [pending, setPending] = useState('');
  const inbox = useQuery({
    queryKey: ['admin-open-message-reports', user?.id],
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data, count, error } = await supabase.from('message_reports')
        .select('id, reported_user_id, created_at, reason, details, conversation_id', { count: 'exact' })
        .eq('status', 'open').order('created_at').limit(20).abortSignal(signal);
      if (error || !data) throw new Error('Unable to load reports');
      return { rows: data, count };
    },
    retry: 1, gcTime: 0,
  });

  async function review(id: string) {
    if (active.current) return;
    active.current = true;
    setPending(id);
    try {
      const { data, error } = await supabase.rpc('admin_review_message_report', { p_report: id });
      if (error) throw error;
      if (data) toast.success('Marked reviewed');
      else toast.info('This report is no longer available.');
      await inbox.refetch();
    } catch {
      toast.error('Couldn’t confirm review. Refresh to check the report.');
    } finally {
      active.current = false;
      setPending('');
    }
  }

  return <Card>
    <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
      <CardTitle>Chat reports</CardTitle>
      <Button variant="outline" size="sm" disabled={inbox.isFetching || !!pending} onClick={() => void inbox.refetch()}>
        <RefreshCw className="mr-2 size-4" />Refresh
      </Button>
    </CardHeader>
    <CardContent>
      {inbox.isError ? <p role="alert">Couldn’t load reports. Refresh to retry.</p>
        : !inbox.data ? <p role="status">Checking for reports…</p>
        : !inbox.data.rows.length ? <p>No open reports.</p> : <>
          <p className="text-sm text-muted-foreground">{inbox.data.count} open. {inbox.data.count > inbox.data.rows.length && 'Showing the oldest 20. '}Mark reviewed after follow-up. This won’t contact or suspend the player.</p>
          <ul className="max-h-96 divide-y overflow-auto">
            {inbox.data.rows.map(report => <li className="py-4 space-y-2 [overflow-wrap:anywhere]" key={report.id}>
              <details>
                <summary className="cursor-pointer py-2 font-medium">{report.reason} · {new Date(report.created_at).toLocaleString()}</summary>
                <p className="whitespace-pre-wrap text-sm">{report.details || 'No additional details.'}</p>
                <p className="my-2 text-xs text-muted-foreground">Reported player · {report.reported_user_id}<br />Conversation · {report.conversation_id ?? 'Unavailable'}</p>
                <Button disabled={!!pending} variant="outline" onClick={() => void review(report.id)}>
                  {pending === report.id ? 'Updating…' : 'Mark reviewed'}
                </Button>
              </details>
            </li>)}
          </ul>
        </>}
    </CardContent>
  </Card>;
}
