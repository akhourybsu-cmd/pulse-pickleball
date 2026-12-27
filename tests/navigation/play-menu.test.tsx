import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PlayMenu } from '@/components/layout/PlayMenu';

// Render the menu inline on the server so the real router links are available to test.
vi.mock('@/components/ui/dropdown-menu', () => {
  const inline = ({ children }: { children: ReactNode }) => children;
  return {
    DropdownMenu: inline,
    DropdownMenuTrigger: inline,
    DropdownMenuContent: inline,
    DropdownMenuGroup: inline,
    DropdownMenuItem: inline,
    DropdownMenuLabel: inline,
    DropdownMenuSeparator: () => null,
  };
});

function links(path: string) {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><PlayMenu /></MemoryRouter>);
  return Array.from(html.matchAll(/<a (.*?)>(.*?)<\/a>/g), ([, attributes, content]) => ({
    to: attributes.match(/href="([^"]+)"/)?.[1],
    text: content.replace(/<[^>]*>/g, ''),
    current: attributes.includes('aria-current="page"'),
  }));
}

describe('Play shortcuts', () => {
  it('links each action to the right flow, including player search and the two schedules', () => {
    const menu = links('/player/dashboard');
    expect(menu.map(({ text, to }) => [text, to])).toEqual([
      ['Record a match', '/player/matches/new'],
      [expect.stringMatching(/^Find play/), '/player/play'],
      ['Find players', '/player/friends?connect=1'],
      ['Host a round robin', '/round-robin/create'],
      ['My round robins', '/player/round-robins'],
      ['My events', '/player/my-events'],
    ]);
    expect(menu.some(item => item.current)).toBe(false);
    expect(links('/player/friends?connect=0').some(item => item.current)).toBe(false);
  });

  it.each([
    ['/player/play/event/weekly-ladder', '/player/play'],
    ['/player/round-robins?tab=history', '/player/round-robins'],
    ['/player/my-events', '/player/my-events'],
    ['/player/friends?connect=1', '/player/friends?connect=1'],
    ['/player/social?from=play&connect=1', '/player/friends?connect=1'],
    ['/round-robin/create', '/round-robin/create'],
    ['/round-robin/event-id', '/player/round-robins'],
    ['/player/community/group/a/competitions/round-robins/abc', '/player/round-robins'],
  ])('marks only the matching destination at %s', (path, target) => {
    expect(links(path).filter(item => item.current).map(item => item.to)).toEqual([target]);
  });
});
