import { createRoot } from 'react-dom/client';
import { getDevice } from '@/lib/pilot/fieldApi';
import { FieldEntry } from '@/components/pilot/FieldEntry';

export function mountField(ticket: string) {
  const key = getDevice(ticket);
  createRoot(document.getElementById('root')!).render(<FieldEntry device={key} invite={ticket} />);
}
