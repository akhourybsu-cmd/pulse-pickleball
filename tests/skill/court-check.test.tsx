import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { CourtCheck } from '../../src/components/skill/CourtCheck';

describe('observed opportunities', () => {
  it('recovers from a failed load, compares counts once, supports undo and keeps each situation separate', async () => {
    const readAnswers = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
      v4_serve_0: 'count_8', v4_return_0: 'not_sure', v4_serve_1: 'usually', v3_serve_1: 'count_9',
    });
    let view!: ReactTestRenderer;
    act(() => { view = create(<CourtCheck readAnswers={readAnswers} focus="serve" />); });
    const button = (name: string) => view.root.findAllByType('button').find(b => b.children.includes(name))!;
    const toggle = async (open: boolean) => {
      await act(async () => { view.root.findByType('details').props.onToggle({ currentTarget: { open } }); });
    };
    const select = (value: string) => act(() => view.root.findByType('select').props.onChange({ target: { value } }));
    const result = () => view.root.findByProps({ className: 'skill-tally-result' }).children.join('');
    const hit = () => act(() => button('Made it').props.onClick());
    expect(readAnswers).not.toHaveBeenCalled();
    await toggle(true);
    expect(view.root.findByProps({ role: 'alert' })).toBeDefined();
    await act(async () => { await button('Try again').props.onClick(); });
    expect(view.root.findAllByType('option')).toHaveLength(2);
    for (let i = 0; i < 10; i++) hit();
    expect(button('Made it').props.disabled).toBe(true);
    expect(result()).toContain('You estimated 8 of 10. You counted 10 of 10.');
    act(() => button(' Undo').props.onClick());
    act(() => button('Missed').props.onClick());
    expect(result()).toContain('You counted 9 of 10.');
    select('v4_return_0');
    expect(button(' Undo').props.disabled).toBe(true);
    for (let i = 0; i < 10; i++) hit();
    expect(result()).toContain('You chose Unsure');
    await toggle(false);
    await toggle(true);
    select('v4_serve_0');
    expect(result()).toContain('You counted 9 of 10.');
    act(() => button('Count another set').props.onClick());
    expect(button(' Undo').props.disabled).toBe(true);
    expect(readAnswers).toHaveBeenCalledTimes(2);
    act(() => view.unmount());
  });
});
