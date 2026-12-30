import { Download } from 'lucide-react';
import protocol from '../../../docs/assessment-v4/PULSE-V4-Pilot-Protocol.pdf?url';
import criteria from '../../../docs/assessment-v4/PULSE-V4-Criteria.pdf?url';
import forms from '../../../docs/assessment-v4/PULSE-V4-Field-Sheets.pdf?url';
import workbook from '../../../docs/assessment-v4/PULSE-V4-Comparison.xlsx?url';
import csv from '../../../docs/assessment-v4/V4-item-crosswalk.csv?url';

export function PermissionNotice() {
  return (
    <div className="space-y-2 rounded-xl border bg-muted/40 p-4 text-sm leading-6">
      <h3 className="font-bold">Read aloud before both visits</h3>
      <p>
        We’re testing how well PULSE questions match doubles play. We plan two 70-minute visits, 7–14 days
        apart. Only the focal player answers questions. Two coaches independently record their actions.
        Participation is optional. You can skip, rest or stop without penalty. Play carries risks of injury or
        fatigue, and observation may feel uncomfortable. There’s no promised benefit or effect on selection,
        ratings or playing time.
      </p>
      <p>
        The digital pilot sends coded counts, broad setting, visit times and coach calls to the private PULSE
        cloud database. No names, photos, recordings or player accounts. The verified owner sees the results.
        Small groups can be recognizable. Hosting systems may keep routine connection logs and backups. We
        only share pooled results.
      </p>
      <p>
        Keep the code. Ask the coordinator in person to delete the packet within 30 days of the first visit.
        After that the live records expire and we can’t locate your contribution. Please ask questions now. Do
        you freely agree?
      </p>
    </div>
  );
}

export function PilotKit() {
  return (
    <section className="space-y-4 text-sm leading-6">
      <h2 className="text-xl font-bold">Prepare the court</h2>
      <p>
        Use the protocol for sampling and analysis. The phone workflow replaces its offline storage step.
        Explain cloud handling separately and get local approval before enrollment. If only offline collection
        was authorized, stay with the paper kit.
      </p>
      <PermissionNotice />
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Freeze assignments and thresholds. Rehearse 20 varied calls per check until each coach reaches 85%
          against the key. Keep practice outside this study.
        </li>
        <li>
          Give every adult the withdrawal code and announce the return location and deadline. Never keep a
          roster. Confirm permission from everyone on court at each visit.
        </li>
        <li>
          Use one focal player and two independent observers. Keep coach A as the provisional reference. Keep
          roles constant for this packet, balance roles across packets and hide results until both visits
          close.
        </li>
        <li>
          Play up to three normal games to 11, win by two, with a 45-minute cap. Synchronize every serve
          attempt as a new rally. Repeat calibration every four packets. Stop for unsafe conditions or
          withdrawal.
        </li>
        <li>
          Review disagreement and missingness first. Before expiry retain only pooled summaries with groups
          under five and revealing complements suppressed. Destroy paper records and copies after the
          withdrawal period.
        </li>
      </ol>
      <h2 className="text-lg font-bold">Blank field materials</h2>
      {[
        [protocol, 'Pilot protocol', 'pdf'],
        [forms, 'Field sheets', 'pdf'],
        [criteria, 'Observation criteria', 'pdf'],
        [workbook, 'Blank comparison workbook', 'xlsx'],
        [csv, '64-item crosswalk', 'csv'],
      ].map(([url, label, ext]) => (
        <a
          className="flex min-h-12 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 font-semibold hover:border-primary"
          key={label}
          href={url}
          download={'PULSE V4 ' + label + '.' + ext}
        >
          {label} · {ext.toUpperCase()}
          <Download className="size-4 shrink-0" />
        </a>
      ))}
      <p>
        The blank workbook is optional and never connects to the live pilot. Phone entries appear under
        Comparisons. Use a new independent evaluation before making any accuracy claim.
      </p>
    </section>
  );
}
