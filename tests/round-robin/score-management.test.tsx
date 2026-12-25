import React from 'react';
import { act, create, type ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { ScoreManagementDialog } from '@/components/round-robin/ScoreManagementDialog';

vi.mock('@/components/ui/dialog',()=>{
  const Box=({children}: {children: React.ReactNode})=><div>{children}</div>;
  return { Dialog:({open,children}: {open:boolean;children:React.ReactNode})=>open?<div>{children}</div>:null,
    DialogContent:Box,DialogDescription:Box,DialogFooter:Box,DialogHeader:Box,DialogTitle:Box };
});
vi.mock('@/components/ui/select',()=>{
  const Box=({children}: {children:React.ReactNode})=><>{children}</>;
  return { Select:({value,onValueChange,children}: {value:string;onValueChange:(v:string)=>void;children:React.ReactNode})=><select value={value} onChange={e=>onValueChange(e.target.value)}>{children}</select>,
    SelectContent:Box,SelectTrigger:Box,SelectValue:()=>null,SelectItem:({value,children}: {value:string;children:React.ReactNode})=><option value={value}>{children}</option> };
});
let root: ReactTestRenderer;
afterEach(()=>{act(()=>root?.unmount());});
const match={id:'game-1',round_no:1,court_no:1,a1_player_id:'a',a2_player_id:'b',b1_player_id:'c',b2_player_id:'d',is_bye:false,team1_score:null,team2_score:null,match_id:null};
const text=(node:ReactTestInstance|string):string=>typeof node==='string'?node:node.children.map(text).join('');
const button=(label:string)=>root.root.findAllByType('button').find(b=>text(b).includes(label))!;
const props={open:true,onOpenChange:vi.fn(),isAdmin:false,ratingEligible:false,getPlayerName:(id:string|null)=>id??'Guest',onEditScore:vi.fn(),onVoidMatch:vi.fn(),onDeleteMatch:vi.fn()};
it('allows entering the first score in a completely unscored event',async()=>{
  await act(async()=>{root=create(<ScoreManagementDialog {...props} schedule={[match]} />);});
  expect(button('Enter Scores')).toBeDefined();
  await act(async()=>button('Enter Scores').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  const fields = root.root.findAllByType('input');
  expect(fields.map(n => n.props.value)).toEqual(['', '']);
  await act(async () => fields[0].props.onChange({ target: { value: '11' } }));
  expect(button('Save').props.disabled).toBe(true);
  await act(async () => fields[1].props.onChange({ target: { value: '0' } }));
  expect(button('Save').props.disabled).toBe(false);
  await act(async () => fields[1].props.onChange({ target: { value: '' } }));
  expect(button('Save').props.disabled).toBe(true);
});
it('opens the requested eligible round without exposing future courts or overriding an in-progress selection', async () => {
  const schedule = [1, 2, 3].map(n => ({ ...match, id: 'game-' + n, round_no: n }));
  const render = (open: boolean, initialRound: number) =>
    <ScoreManagementDialog {...props} open={open} currentRound={2} initialRound={initialRound} schedule={schedule} />;
  await act(async () => { root = create(render(true, 2)); });
  const selector = () => root.root.findAllByType('select')[0];
  expect(selector().props.value).toBe('2');
  expect(selector().findAllByType('option').map(node => node.props.value)).toEqual(['1', '2']);
  await act(async () => selector().props.onChange({ target: { value: '1' } }));
  await act(async () => root.update(render(true, 2)));
  expect(selector().props.value).toBe('1');
  await act(async () => root.update(render(false, 2)));
  await act(async () => root.update(render(true, 2)));
  expect(selector().props.value).toBe('2');
});

it('keeps typed scores through a roster/schedule refresh with unchanged results',async()=>{
  const save=vi.fn().mockResolvedValue(undefined);
  await act(async()=>{root=create(<ScoreManagementDialog {...props} onEditScore={save} schedule={[match]} />);});
  await act(async()=>button('Enter Scores').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async()=>{
    root.root.findAllByType('input')[0].props.onChange({target:{value:'11'}});
    root.root.findAllByType('input')[1].props.onChange({target:{value:'7'}});
  });
  await act(async()=>root.update(<ScoreManagementDialog {...props} onEditScore={save} schedule={[{...match}]} />));
  expect(root.root.findAllByType('input').map(n=>n.props.value)).toEqual([11,7]);
  await act(async()=>button('Save').props.onClick());
  expect(save).toHaveBeenCalledWith('game-1',11,7);
});
vi.mock('@/components/ui/alert-dialog',()=>{
  const Box=({children}: {children:React.ReactNode})=><div>{children}</div>;
  const Btn=({children,...props}: React.ButtonHTMLAttributes<HTMLButtonElement>)=><button {...props}>{children}</button>;
  return { AlertDialog:({open,children}: {open:boolean;children:React.ReactNode})=>open?<section>{children}</section>:null,
    AlertDialogContent:Box,AlertDialogDescription:Box,AlertDialogFooter:Box,AlertDialogHeader:Box,AlertDialogTitle:Box,AlertDialogAction:Btn,AlertDialogCancel:Btn };
});
it('keeps failed saves retryable and validates the server win-by-two rule before submitting',async()=>{
  const save=vi.fn().mockRejectedValueOnce(new Error('Network interrupted')).mockResolvedValue(undefined);
  await act(async()=>{root=create(<ScoreManagementDialog {...props} onEditScore={save} schedule={[match]} />);});
  await act(async()=>button('Enter Scores').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async()=>{
    root.root.findAllByType('input')[0].props.onChange({target:{value:'11'}});
    root.root.findAllByType('input')[1].props.onChange({target:{value:'10'}});
  });
  expect(button('Save').props.disabled).toBe(true);
  await act(async()=>root.root.findAllByType('input')[1].props.onChange({target:{value:'7'}}));
  await act(async()=>button('Save').props.onClick());
  expect(root.root.findAllByType('input').map(n=>n.props.value)).toEqual([11,7]);
  expect(root.root.findAllByProps({role:'alert'}).some(node=>text(node).includes('Network interrupted'))).toBe(true);
  expect(button('Save').props.disabled).toBe(false);
  await act(async()=>button('Save').props.onClick());
  expect(save).toHaveBeenCalledTimes(2);
});
it('keeps failed result removal open for retry and blocks duplicate pending requests',async()=>{
  let finish!:()=>void;
  const remove=vi.fn().mockRejectedValueOnce(new Error('Could not confirm result removal'))
    .mockImplementationOnce(()=>new Promise<void>(resolve=>{finish=resolve;}));
  await act(async()=>{root=create(<ScoreManagementDialog {...props} onVoidMatch={remove} schedule={[{...match,team1_score:11,team2_score:7,match_id:'saved'}]} />);});
  await act(async()=>button('Void Match').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async()=>button('Void Match').props.onClick());
  const confirm=()=>root.root.findAllByType('button').filter(b=>text(b)==='Void Match').at(-1)!;
  await act(async()=>confirm().props.onClick({preventDefault:vi.fn()}));
  expect(root.root.findAllByProps({role:'alert'}).some(n=>text(n).includes('Could not confirm'))).toBe(true);
  await act(async()=>{const click=confirm().props.onClick; click({preventDefault:vi.fn()}); click({preventDefault:vi.fn()});});
  expect(remove).toHaveBeenCalledTimes(2);
  expect(button('Processing...').props.disabled).toBe(true);
  await act(async()=>finish());
  expect(button('Enter Scores')).toBeUndefined();
  expect(button('Edit Score')).toBeDefined();
});
it('starts on an available scored round after completion and hides entry for unfinished matches',async()=>{
  await act(async()=>{root=create(<ScoreManagementDialog {...props} eventStatus="completed" schedule={[{...match,id:'unplayed'}, {...match,id:'scored',round_no:2,team1_score:11,team2_score:7,match_id:'saved'}]} />);});
  expect(button('Enter Scores')).toBeUndefined();
  expect(root.root.findAllByType('select')[0].props.value).toBe('2');
  expect(button('Edit Score')).toBeDefined();
});
it('does not silently round fractional scores into a valid result',async()=>{
  await act(async()=>{root=create(<ScoreManagementDialog {...props} schedule={[match]} />);});
  await act(async()=>button('Enter Scores').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async()=>root.root.findAllByType('input')[0].props.onChange({target:{value:'11.5'}}));
  await act(async()=>root.root.findAllByType('input')[1].props.onChange({target:{value:'7'}}));
  expect(button('Save').props.disabled).toBe(true);
});
it('keeps saved and unassigned courts out of Enter Scores and only offers removal for a saved score', async () => {
  const saved = { ...match, id: 'saved', court_no: 2, team1_score: 0, team2_score: 11, match_id: 'history' };
  const waiting = { ...match, id: 'unassigned', court_no: 3, a1_player_id: null };
  await act(async () => { root = create(<ScoreManagementDialog {...props} isAdmin schedule={[match, saved, waiting]} />); });
  const choices = () => root.root.findAllByType('select')[1].findAllByType('option').map(n => n.props.value);
  await act(async () => button('Enter Scores').props.onClick());
  expect(choices()).toEqual([match.id]);
  await act(async () => button('Back').props.onClick());
  await act(async () => button('Edit Score').props.onClick());
  expect(choices()).toEqual([saved.id]);
  await act(async () => button('Back').props.onClick());
  await act(async () => root.update(<ScoreManagementDialog {...props} isAdmin schedule={[match, waiting]} />));
  expect(button('Delete Match')).toBeUndefined();
  expect(button('Void Match')).toBeUndefined();
});

const savedCourt = { ...match, team1_score: 11, team2_score: 7, match_id: 'history' };
it.each([
  { update: { team2_score: 8 }, version: 1 },
  { update: { match_id: 'replaced' }, version: 1 },
  { update: { a1_player_id: 'substitute' }, version: 1 },
  { update: {}, version: 2 },
  { update: { abandoned: true }, version: 1 },
])('requires fresh review on a live update to the selected court %j', async ({ update, version }) => {
  const save = vi.fn();
  const render = (v: number, changes = {}) => <ScoreManagementDialog {...props} onEditScore={save}
    scheduleVersion={v} schedule={[{ ...savedCourt, ...changes }]} />;
  await act(async () => { root = create(render(1)); });
  await act(async () => button('Edit Score').props.onClick());
  await act(async () => root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async () => root.root.findAllByType('input')[1].props.onChange({target:{value:'0'}}));
  expect(button('Update score').props.disabled).toBe(false);
  await act(async () => root.update(render(version, update)));
  expect(button('Update score').props.disabled).toBe(true);
  await act(async () => button('Update score').props.onClick());
  expect(save).not.toHaveBeenCalled();
  await act(async () => button('Review latest').props.onClick());
  expect(button('Update score')).toBeUndefined();
});

it('closes a pending void confirmation when another host changes the result', async () => {
  const render = (score: number) => <ScoreManagementDialog {...props} schedule={[{ ...savedCourt, team2_score: score }]} />;
  await act(async () => { root = create(render(7)); });
  await act(async () => button('Void Match').props.onClick());
  await act(async () => root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async () => button('Void Match').props.onClick());
  expect(root.root.findAllByType('section')).toHaveLength(1);
  await act(async () => root.update(render(5)));
  expect(root.root.findAllByType('section')).toHaveLength(0);
  expect(button('Void Match').props.disabled).toBe(true);
  expect(button('Review latest')).toBeDefined();
});

it('pauses an unconfirmed entry during a read outage and preserves both scores until reconnected', async () => {
  const render = (error: string | null) => <ScoreManagementDialog {...props} schedule={[match]} loadError={error} onRefresh={vi.fn()} />;
  await act(async () => { root = create(render(null)); });
  await act(async () => button('Enter Scores').props.onClick());
  await act(async () => root.root.findAllByType('select')[1].props.onChange({target:{value:match.id}}));
  await act(async () => root.root.findAllByType('input').forEach((field, i) => field.props.onChange({target:{value: i ? '11' : '0'}})));
  await act(async () => root.update(render("Check connection.")));
  expect(button('Save').props.disabled).toBe(true);
  await act(async () => root.update(render(null)));
  expect(root.root.findAllByType('input').map(n => n.props.value)).toEqual([0,11]);
  expect(button('Save').props.disabled).toBe(false);
});
