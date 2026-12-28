import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { publicPreviewHtml } from '../../scripts/assessment-preview.mjs';
import pages from '@/lib/publicPages.json';

const read = (file: string) => readFileSync(file, 'utf8');
it('keeps share previews and canonical URLs aligned with each public page including trailing slashes', () => {
  const index = read('index.html');
  const rules: {source: string; destination: string}[] = JSON.parse(read('firebase.json')).hosting.rewrites;
  for (const [slug, page] of Object.entries(pages)) {
    const preview = publicPreviewHtml(index, page);
    expect(preview).toContain('rel="canonical" href="https://pulsepb.com' + page.path + '"');
    expect(preview).toContain('property="og:url" content="https://pulsepb.com' + page.path + '"');
    expect(preview).toContain('name="twitter:title" content="' + page.title.replaceAll('&', '&amp;') + '"');
    expect(preview).toContain('property="og:description" content="' + page.description + '"');
    expect(preview.split('<body>')[1]).toEqual(index.split('<body>')[1]);
    for (const path of [page.path, page.path + '/']) {
      expect(rules.find(r => [path, '**'].includes(r.source))?.destination).toEqual('/' + slug + '-preview.html');
    }
  }
});
it('keeps unverified stats, unreleased features and compliance badges out of player acquisition', () => {
  const player = 'src/components/players-landing/';
  const acquisition = [read('src/pages/PlayersLanding.tsx'), read('public/llms.txt'), ...Object.values(pages).map(p => p.description),
    ...readdirSync(player).filter(f => f.endsWith('.tsx')).map(f => read(player + f))].join(' ');
  expect(acquisition).not.toMatch(/tournament|one.tap|under a minute|in seconds|\d,000\+|500\+|\/v\/example/i);
  for (const page of ['TermsOfService', 'PrivacyPolicy']) {
    const content = read('src/components/legal/' + page + '.tsx');
    expect(content).not.toMatch(/store ready|compliant|<Badge/i);
    expect(content).toContain('mailto:support@pulsepb.com');
    expect(content).toContain('href="/delete-account"');
  }
});
