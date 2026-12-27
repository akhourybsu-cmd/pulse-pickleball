import React from 'react';
import { act, create, type ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PlayerManagementDialog } from '@/components/round-robin/PlayerManagementDialog';

const activity=vi.hoisted(()=>({done:vi.fn(),fail:vi.fn()}));
vi.mock('@/components/ui/avatar',()=>({
  Avatar:({children}: {children:React.ReactNode})=><span>{children}</span>,
  AvatarFallback:({children}: {children:React.ReactNode})=><span>{children}</span>,
  AvatarImage:()=>null,
}));
vi.mock('@/components/ui/pulse-activity',()=>({startPulseActivity:()=>activity}));
vi.mock('@/components/round-robin/ResponsiveSettingsModal',()=>({
  ResponsiveSettingsModal:({children,footer,onOpenChange,busy}: {children:React.ReactNode;footer:React.ReactNode;onOpenChange:(open:boolean)=>void;busy:boolean})=><div><button onClick={()=>onOpenChange(false)}>Dismiss sheet</button><fieldset disabled={busy}>{children}</fieldset>{footer}</div>,
  ModalActions:({children}: {children:React.ReactNode})=><div>{children}</div>,
}));
vi.mock('@/components/round-robin/PlayerPickerSheet',()=>({
  PlayerPickerSheet:({excludePlayerIds,onPlayersChange}: {excludePlayerIds:string[];onPlayersChange:(p:unknown[])=>void})=>
    <button data-excluded={excludePlayerIds} onClick={()=>onPlayersChange([{id:excludePlayerIds.includes('p5')?'p6':'p5',isGuest:false,full_name:'John',display_name:'John'}])}>Pick John</button>,
}));
vi.mock('@/components/ui/select',()=>{
  const Box=({children}: {children:React.ReactNode})=><>{children}</>;
  return { Select:({value,onValueChange,children}: {value:string;onValueChange:(v:string)=>void;children:React.ReactNode})=><select value={value} onChange={e=>onValueChange(e.target.value)}>{children}</select>,
    SelectContent:Box,SelectTrigger:Box,SelectValue:()=>null,SelectItem:({value,children}: {value:string;children:React.ReactNode})=><option value={value}>{children}</option> };
});
let root:ReactTestRenderer;
beforeEach(()=>vi.clearAllMocks());
afterEach(()=>act(()=>root?.unmount()));
const text=(n:ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(text).join('');
const button=(label:string)=>root.root.findAllByType('button').find(b=>text(b)===label)!;
const props={open:true,onOpenChange:vi.fn(),eventStatus:'live' as const,currentRound:3,totalRounds:7,hasSchedule:true,firstAdjustableRound:4,eventFormat:'open' as const,
  scheduleVersion:0,
  schedule:[{id:'match',round_no:3,court_no:1,is_bye:false,a1_player_id:'p0',a2_player_id:'p1',b1_player_id:'p2',b2_player_id:'p3',team1_score:null,team2_score:null}],
  players:Array.from({length:6},(_,i)=>({id:`r${i}`,player_id:`p${i}`,active:true,profiles:{id:`p${i}`,full_name:`Player ${i}`,display_name:null}})),
  onAddPlayers:vi.fn().mockResolvedValue(1),onMarkInactive:vi.fn().mockResolvedValue(true),onSubstitute:vi.fn().mockResolvedValue(undefined)};
const openMode=async(label:string)=>{
  await act(async()=>{root=create(<PlayerManagementDialog {...props} />)});
  await act(async()=>root.root.findAllByType('button').find(b=>text(b).includes(label))!.props.onClick());
};
it('allows a resting roster member and sends current-plus-future scope',async()=>{
  await openMode('Substitute player');
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  expect(button('Pick John').props['data-excluded']).toEqual(['p0']);
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:'current_future'}}));
  expect(root.root.findAllByType('select')[1].props.value).toBe('current_future');
  await act(async()=>button('Substitute Player').props.onClick());
  expect(props.onSubstitute).toHaveBeenCalledWith('r0',{playerId:'p5',guestPlayerId:null,guestName:undefined},'current_future',false,0);
});
it('does not report removal before confirmation or after cancellation',async()=>{
  let resolve!:(v:boolean)=>void;
  props.onMarkInactive.mockImplementationOnce(()=>new Promise<boolean>(r=>{resolve=r}));
  await openMode('Remove from roster');
  await act(async()=>button('Remove from roster').props.onClick());
  let pending:Promise<void>;
  await act(async()=>{pending=button('Remove').props.onClick()});
  expect(activity.done).not.toHaveBeenCalled();
  await act(async()=>{resolve(false);await pending});
  expect(activity.done).not.toHaveBeenCalledWith('Roster updated');
  expect(activity.done).toHaveBeenCalledWith('Removal cancelled');
});
it('leaves failed substitutions ready to retry without a success animation',async()=>{
  props.onSubstitute.mockRejectedValueOnce(new Error('Schedule changed'));
  await openMode('Substitute player');
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>button('Substitute Player').props.onClick());
  expect(activity.fail).toHaveBeenCalled();
  expect(activity.done).not.toHaveBeenCalled();
  expect(button('Substitute Player').props.disabled).toBe(true);
  expect(text(root.root)).toContain('Review latest');
});
it('previews a promotion before committing and keeps balancing consent specific to this selection', async () => {
  const waiting = { ...props.players[5], active: false, registration_status: "waitlisted" };
  const preview = vi.fn().mockReturnValue({ games: 4, previousGames: 3, rounds: 8, equalGames: true, firstRound: 5, firstCourt: 2 });
  await act(async () => {
    root = create(<PlayerManagementDialog {...props} scheduleVersion={6} equalGames previewAdditions={preview}
      players={[...props.players.slice(0, 5), waiting]} />);
  });
  await act(async () => button("Add to roster").props.onClick());
  expect(props.onAddPlayers).not.toHaveBeenCalled();
  expect(text(root.root)).toContain("First game in Round 5 · Court 2");
  expect(text(root.root)).toContain("3 to 4 games each");
  expect(text(root.root)).toContain("7 to 8 rounds");
  const checkbox = () => root.root.findAllByType("input").find(i => i.props.type === "checkbox")!;
  await act(async () => checkbox().props.onChange({ target: { checked: true } }));
  await act(async () => button("Add Player").props.onClick());
  expect(props.onAddPlayers).toHaveBeenCalledWith([expect.objectContaining({ playerId: "p5" })], true, 6);
  await act(async () => root.root.findAllByType("button").find(b => text(b).includes("Add player"))!.props.onClick());
  expect(checkbox().props.checked).toBe(false);
});

it('allows a draft to drop below four without offering schedule actions', async () => {
  await act(async () => {
    root = create(<PlayerManagementDialog {...props} eventStatus="draft" currentRound={null}
      players={props.players.slice(0, 4)} schedule={[]} hasSchedule={false} equalGames />);
  });
  const remove = root.root.findAllByType("button").find(b => text(b).includes("Remove from roster"))!;
  expect(remove.props.disabled).toBeFalsy();
  await act(async () => remove.props.onClick());
  expect(text(root.root)).not.toContain("Allow balanced games");
  await act(async () => button("Remove from roster").props.onClick());
  await act(async () => button("Remove").props.onClick());
  expect(props.onMarkInactive).toHaveBeenCalledWith("r0", false, 0);
});

it('keeps the balanced fallback opt-in and sends it only when checked',async()=>{
  await act(async()=>{root=create(<PlayerManagementDialog {...props} equalGames />)});
  await act(async()=>root.root.findAllByType('button').find(b=>text(b).includes('Substitute player'))!.props.onClick());
  const checkbox=()=>root.root.findAllByType('input').find(i=>i.props.type==='checkbox')!;
  expect(checkbox().props.checked).toBe(false);
  await act(async()=>checkbox().props.onChange({target:{checked:true}}));
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>button('Substitute Player').props.onClick());
  expect(props.onSubstitute).toHaveBeenCalledWith('r0',{playerId:'p5',guestPlayerId:null,guestName:undefined},'global',true,0);
});

it.each(['add', 'substitute'] as const)('locks %s inputs and dismissal, suppresses double taps, and unlocks for retry', async mode => {
  let fail!: (error: Error) => void;
  const mutation = mode === 'add' ? props.onAddPlayers : props.onSubstitute;
  mutation.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  await openMode(mode === 'add' ? 'Add player' : 'Substitute player');
  if (mode === 'substitute') await act(async () => root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async () => button('Pick John').props.onClick());
  const label = mode === 'add' ? 'Add Player' : 'Substitute Player';
  const submit = button(label).props.onClick;
  let pending!: Promise<void>;
  await act(async () => { pending = submit(); void submit(); });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(button('Back').props.disabled).toBe(true);
  expect(button('Cancel').props.disabled).toBe(true);
  expect(root.root.findByType('fieldset').props.disabled).toBe(true);
  await act(async () => { button('Dismiss sheet').props.onClick(); button('Back').props.onClick(); });
  expect(props.onOpenChange).not.toHaveBeenCalled();
  await act(async () => { fail(new Error('Connection interrupted')); await pending; });
  expect(activity.done).not.toHaveBeenCalled();
  expect(button(label).props.disabled).toBe(true);
  expect(root.root.findByType('fieldset').props.disabled).toBe(false);
  await act(async () => button('Review latest').props.onClick());
  if (mode === 'substitute') {
    await act(async () => root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
    await act(async () => button('Pick John').props.onClick());
  }
  await act(async () => button(label).props.onClick());
  expect(mutation).toHaveBeenCalledTimes(2);
});

it("removes a concurrent arrival from the preview and prevents a second addition after review", async () => {
  await openMode("Add player");
  await act(async () => button("Pick John").props.onClick());
  expect(text(root.root)).toContain("7 players after this change");
  const arrival = { ...props.players[0], id: "r6", player_id: "p6" };
  await act(async () => root.update(<PlayerManagementDialog {...props}
    players={[...props.players, arrival]} scheduleVersion={1} />));
  expect(text(root.root)).not.toContain("8 players after this change");
  await act(async () => button("Review latest").props.onClick());
  expect(button("Add Player").props.disabled).toBe(true);
  expect(props.onAddPlayers).not.toHaveBeenCalled();
});

it('never widens a one-round replacement when live play advances', async () => {
  await openMode('Substitute player');
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>root.root.findAllByType('select')[1].props.onChange({target:{value:'3'}}));
  await act(async()=>root.update(<PlayerManagementDialog {...props} currentRound={4} scheduleVersion={1} />));
  expect(root.root.findAllByType('select')[1].props.value).toBe('3');
  expect(button('Substitute Player').props.disabled).toBe(true);
  expect(text(root.root)).toContain('The live round changed');
  await act(async()=>button('Substitute Player').props.onClick());
  expect(props.onSubstitute).not.toHaveBeenCalled();
  await act(async()=>button('Review latest').props.onClick());
  expect(root.root.findAllByType('select')[1].props.value).toBe('3');
});

it('requires explicit review after a concurrent update and submits the reviewed version', async () => {
  await openMode('Substitute player');
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>root.update(<PlayerManagementDialog {...props} scheduleVersion={2} />));
  await act(async()=>button('Substitute Player').props.onClick());
  expect(props.onSubstitute).not.toHaveBeenCalled();
  await act(async()=>button('Review latest').props.onClick());
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>button('Substitute Player').props.onClick());
  expect(props.onSubstitute).toHaveBeenCalledWith('r0',expect.anything(),'global',false,2);
});

it('keeps a failed refresh from approving a stale edit', async () => {
  await openMode('Substitute player');
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>root.update(<PlayerManagementDialog {...props} scheduleVersion={2} onRefresh={vi.fn().mockRejectedValue(new Error('Network offline'))} />));
  await act(async()=>button('Review latest').props.onClick());
  expect(button('Substitute Player').props.disabled).toBe(true);
  expect(root.root.findAllByType('select')[0].props.value).toBe('r0');
  expect(text(root.root)).toContain('could not be confirmed');
});

it('clears the replacement when the outgoing player changes', async () => {
  await openMode('Substitute player');
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r0'}}));
  await act(async()=>button('Pick John').props.onClick());
  await act(async()=>root.root.findAllByType('select')[0].props.onChange({target:{value:'r1'}}));
  expect(button('Substitute Player').props.disabled).toBe(true);
});

it('does not send another removal or dismiss the roster while a live-match decision is pending', async () => {
  let cancel!: (value: boolean) => void;
  props.onMarkInactive.mockImplementationOnce(() => new Promise<boolean>(resolve => { cancel = resolve; }));
  await openMode('Remove from roster');
  await act(async () => button('Remove from roster').props.onClick());
  const submit = button('Remove').props.onClick;
  let pending!: Promise<void>;
  await act(async () => { pending = submit(); void submit(); button('Dismiss sheet').props.onClick(); });
  expect(props.onMarkInactive).toHaveBeenCalledTimes(1);
  expect(props.onOpenChange).not.toHaveBeenCalled();
  await act(async () => { cancel(false); await pending; });
  expect(button('Remove').props.disabled).toBe(false);
  expect(activity.done).toHaveBeenCalledWith('Removal cancelled');
});
