/* eslint-disable @typescript-eslint/no-explicit-any, react-refresh/only-export-components -- Isolated, deliberately generic Supabase test double. */
import React, {createContext,useContext} from 'react';

type Row=Record<string,any>;
let currentUser='owner';
const UserContext=createContext('owner');
export function QaAuth({user,children}:{user:string;children:React.ReactNode}) {currentUser=user;return <UserContext.Provider value={user}>{children}</UserContext.Provider>}
export function useAuthState(){const id=useContext(UserContext);return {user:{id},isAuthenticated:true,loading:false,profile:null};}
export const isSkillAssessmentEnabled=()=>false;
const stamp='2026-09-01T12:00:00Z';
const base={created_at:stamp,updated_at:stamp};
const league={...base,id:'league',name:'ELEVENO Community Doubles League',description:'Weekly play, welcoming competition, and an organized season.',created_by:'owner',status:'active',visibility:'private',league_type:'doubles',location:'ELEVENO • Main courts',rating_eligible:false,guests_allowed:true,invite_code:'ELEVENO26',skill_min:null,skill_max:null};
const seasons=[{...base,id:'season',league_id:'league',name:'Autumn 2026 • Community season',status:'active',start_date:'2026-09-01',end_date:'2026-12-01',registration_deadline:'2026-10-01'},
  {...base,id:'old',league_id:'league',name:'Summer 2026 • Previous season',status:'completed',start_date:'2026-05-01',end_date:'2026-08-01',registration_deadline:null}];
const profiles=['Alex Organizer','Charlotte A Very Long Player Name','Mateo Rivera','Jordan Lee','Sam Substitute','Taylor Assistant'].map((name,i)=>({id:['owner','player','p3','p4','sub','assistant'][i],display_name:name,full_name:name,avatar_url:null,first_name:name.split(' ')[0],last_name:name.split(' ').slice(1).join(' ')}));
export const tables:Record<string,Row[]>={
  leagues:[league],league_seasons:seasons,profiles_public:profiles,
  league_members:profiles.filter(p=>p.id!=='sub').map((p,i)=>({...base,id:`mem${i}`,league_id:'league',season_id:'season',user_id:p.id,role:p.id==='assistant'?'manager':'player',status:p.id==='p4'?'pending':'active',joined_at:stamp})),
  league_teams:[{...base,id:'team-a',league_id:'league',season_id:'season',name:'The Long-Named Cross-Court Crew',status:'active',captain_user_id:'owner'}, {...base,id:'team-b',league_id:'league',season_id:'season',name:'Kitchen Collective',status:'active',captain_user_id:'p3'}],
  league_team_members:['owner','player','p3','p4'].map((id,i)=>({...base,id:`tm${i}`,team_id:i<2?'team-a':'team-b',user_id:id,status:'active',role:'player'})),
  league_sessions:[{...base,id:'session',league_id:'league',season_id:'season',name:'Week 1 • Thursday evening',scheduled_date:'2026-09-10',start_time:'18:00',end_time:'20:00',court_count:4,location:'ELEVENO — Courts 1–4',status:'published'}],
  league_matches:['scheduled','score_submitted','verified','disputed'].map((status,i)=>({...base,id:`match${i}`,league_id:'league',season_id:'season',session_id:'session',court_number:i+1,scheduled_time:`2026-09-10T${18+i}:00:00Z`,team_a_id:'team-a',team_b_id:'team-b',player_a_id:'owner',player_b_id:'player',player_c_id:'p3',player_d_id:'p4',status,team_a_score:i?11:null,team_b_score:i?7:null,verified_by:i?['p3']:[],score_submitted_by:i?'p3':null,score_submitted_at:i?stamp:null,dispute_reason:status==='disputed'?'Please check the score.':null,forfeit_winner_team_id:null,ladder_batch_group_id:null,linked_match_id:null})),
  league_substitutes:[{...base,id:'subrow',league_id:'league',season_id:'season',user_id:'sub',notes:'Available for evening play',status:'active'}],
  league_audit_log:[],
};
const ladderPreview = new URLSearchParams(window.location.search);
if (ladderPreview.has('ladder')) {
  league.league_type='ladder'; league.status=ladderPreview.has('active')?'active':'draft';
  seasons[0].status=ladderPreview.has('active')?'active':'draft';
  tables.ladder_settings=[{...base,id:'settings',league_id:'league',season_id:'season',status:'active',batches_per_week:2,total_weeks:5,court_count:1,movement_rule:'one_up_one_down',initial_order_source:'manual',auto_advance:false}];
  tables.ladder_batches=[{...base,id:'batch1',league_id:'league',season_id:'season',session_id:'session',week_number:1,batch_number:1,status:'finalized',start_snapshot_id:'initial',result_snapshot_id:'result'}];
  tables.ladder_snapshots=[{id:'result',season_id:'season',player_ids:['owner','player','p3','p4']}];
  tables.league_sessions[0].week_number=1;
}
// Variants for testing the same components without changing live leagues.
for (const format of ["singles", "team", "flex"]) if (ladderPreview.has(format)) league.league_type = format;
if (ladderPreview.has("rotating") || ["singles", "flex", "ladder"].includes(league.league_type)) {
  tables.league_teams = [];
  tables.league_team_members = [];
  for (const match of tables.league_matches) {
    match.team_a_id = match.team_b_id = null;
    if (league.league_type === "singles") {
      match.player_a_id = "player";
      match.player_b_id = match.player_d_id = null;
    }
  }
}
if (ladderPreview.has("mixed")) tables.league_matches.push({
  ...tables.league_matches[2], id: "rotation", team_a_id: null, team_b_id: null, team_a_score: 0, team_b_score: 11,
});
if (ladderPreview.has("live") && league.league_type === "ladder") {
  tables.ladder_batches[0].status = "in_progress";
  tables.league_members.find(m => m.user_id === "p4")!.status = "active";
  tables.ladder_batch_groups = [{ id: "court", batch_id: "batch1", group_index: 1, court_number: 1, wave: 1, player_ids: ["owner","player","p3","p4"] }];
  tables.league_matches = tables.league_matches.slice(0,3).map((m,i) => ({...m, ladder_game_number: i+1,
    ladder_batch_group_id: "court", court_number: 1, player_b_id: ["player","p3","p4"][i],
    player_c_id: ["p3","p4","player"][i], player_d_id: ["p4","player","p3"][i]}));
}
if (ladderPreview.has("unconfigured")) {
  tables.ladder_settings = [];
  tables.ladder_batches = [];
  tables.ladder_snapshots = [];
  tables.league_matches = [];
}
if (ladderPreview.has("week2only")) {
  tables.league_members.find(m => m.user_id === "p4")!.status = "active";
  tables.league_sessions[0].week_number = 2;
}
if (ladderPreview.has("fresh")) {
  seasons.unshift({...seasons[0], id:"fresh", name:"Winter · New season", status:"draft"});
}
if (ladderPreview.has("future")) {
  const season = tables.league_sessions[0];
  season.scheduled_date = "2099-09-10";
  tables.league_sessions.unshift({...season, id:"earlier", name:"Other division", scheduled_date:"2099-09-09"});
  for (const match of tables.league_matches) match.scheduled_time = null;
}
const custom = { primary_color:"#c73c70", secondary_color:"#63234a", accent_color:"#ffc2b0" };
if (ladderPreview.has("custom")) Object.assign(league,{branding:custom});
if (ladderPreview.has("bright")) Object.assign(league,{branding:{primary_color:"#fff100",secondary_color:"#ffffff",accent_color:"#ffffff"}});
if (ladderPreview.has("cover")) Object.assign(league,{branding:{...custom,cover_url:"/pulse-og.png",logo_url:"/pulse-icon-192.png",logo_shape:"circle",logo_fit:"contain"}});
if (ladderPreview.has("broken")) Object.assign(league,{branding:{...custom,cover_url:"/missing.jpg",logo_url:"/missing.png"}});
if (ladderPreview.has("long")) {
  league.name = "SouthCoastThursdayNightPickleballChampionshipSeries · Open Doubles";
  seasons[0].name = "Late Summer Championship Series • South Coast Open Division";
  league.location = "North Pavilion at the Outdoor Pickleball Center";
}
if (ladderPreview.has("hub")) {
  tables.leagues.push(...[
    ["ladder", "Harbor Lights Ladder"], ["singles", "Sunset Singles"], ["team","The Northside Cup"],
    ["flex", "Early Birds"], ["doubles", "West End Doubles"],
  ].map(([league_type,name],index)=>({...league, league_type, name, id:"club-"+index, branding:index===1 ? custom : {}})));
}
function from(table:string) {
  const filters:((r:Row)=>boolean)[]=[];let single=false;let range:[number,number]=[0,999999];let op='read';let payload:Row|Row[]={};let opts:Row={};
  const q:Row={
    select:(_cols?:string, options:Row={})=>{opts=options;return q},eq:(key:string,val:unknown)=>{filters.push(r=>r[key]===val);return q},
    is:(key:string,val:unknown)=>q.eq(key,val),neq:(key:string,val:unknown)=>{filters.push(r=>r[key]!==val);return q},in:(key:string,val:unknown[])=>{filters.push(r=>val.includes(r[key]));return q},
    not:(key:string,_op:string,val:unknown)=>{filters.push(r=>r[key]!==val);return q},or:()=>q,ilike:()=>q,
    order:()=>q,limit:(n:number)=>{range=[0,n-1];return q},range:(a:number,b:number)=>{range=[a,b];return q},
    abortSignal:()=>q,throwOnError:()=>q,
    maybeSingle:()=>{single=true;return q},single:()=>{single=true;return q},
    insert:(p:Row|Row[])=>{op='insert';payload=p;return q},update:(p:Row)=>{op='update';payload=p;return q},
    upsert:(p:Row)=>{op='insert';payload=p;return q},delete:()=>{op='delete';return q},
    then:(resolve:(result:Row)=>unknown,reject:(e:unknown)=>unknown)=>Promise.resolve().then(()=>{
      const all=tables[table]??[];let rows=all.filter(r=>filters.every(test=>test(r)));
      if(op==='insert'){rows=(Array.isArray(payload)?payload:[payload]).map(p=>({...base,id:crypto.randomUUID(),...p}));tables[table]=[...all,...rows]}
      if(op==='update' && table==='league_matches' && ladderPreview.has("conflict") && rows.length) {
        ladderPreview.delete("conflict");
        Object.assign(rows[0], { status:"verified", team_a_score:11, team_b_score:4, updated_at:new Date().toISOString() });
        rows=[];
      }
      if(op==='update'){rows.forEach(r=>Object.assign(r,payload,{updated_at:new Date().toISOString()}))}
      const count=rows.length;rows=rows.slice(range[0],range[1]+1).map(r=>({...r}));
      return {data:opts.head?null:single?rows[0]??null:rows,error:null,count};
    }).then(resolve,reject),
  };return q;
}
export const supabase={from,auth:{getUser:async()=>({data:{user:{id:currentUser}},error:null}),getSession:async()=>({data:{session:{user:{id:currentUser}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  rpc:(name:string,args?:Row)=>{
    const request = Promise.resolve().then(() => {
    if (name === "join_league_by_code") return {data: league.id, error: null};
    if (name === "set_league_branding") {
      Object.assign(league,{branding:args?.p_branding});
      return {data:null,error:null};
    }
    if (name === "get_my_leagues_with_context") return {data:tables.leagues.map(l => ({
      league_id:l.id, league_name:l.name, league_league_type:l.league_type, league_status:l.status,
      league_branding:l.branding, league_location:l.location, league_created_by:l.created_by, membership_id:"member-"+l.id,
      membership_role:"player",season_id:"season", season_name:seasons[0].name,season_status:"active",
    })),error:null};
    if (name === "find_league_by_invite_code" || name === "browse_league_invitations") {
      return {data:(name === "find_league_by_invite_code" ? [league] : tables.leagues).map(l=>({...l, registration_open:true})),error:null};
    }
    if (name === "apply_league_match_review") {
      const match = tables.league_matches.find(m => m.id === args?.p_match_id);
      if (!match || !args) return {data:null,error:{message:"Unavailable"}};
      if (ladderPreview.has("conflict")) {
        ladderPreview.delete("conflict");
        Object.assign(match, { team_b_score:4, updated_at:new Date().toISOString() });
      }
      if (args.p_expected_updated_at !== match.updated_at) return {data:null,error:{code:"40001",message:"This match changed."}};
      const action = args.p_action;
      if (action === "dispute") Object.assign(match,{status:"disputed",dispute_reason:args.p_reason});
      else if (action === "forfeit") Object.assign(match,{status:"forfeit",forfeit_winner_team_id:args.p_winner_team_id,team_a_score:null,team_b_score:null});
      else Object.assign(match, {status: action === "submit" ? "score_submitted" : "verified",
        team_a_score:args.p_team_a_score,team_b_score:args.p_team_b_score,verified_by:[currentUser],score_submitted_by:currentUser});
      match.updated_at=new Date().toISOString();
      return {data:true,error:null};
    }
    if (name==="get_league_creation_capacity") return {data:[{owned:0,max_leagues:1,remaining:1,is_admin:false}],error:null};
    if (name==="create_league") {
      Object.assign(league,{name:args?.p_name,league_type:args?.p_league_type,status:"draft"});
      for (const key of Object.keys(tables)) if (key!=="leagues" && key!=="profiles_public") tables[key]=[];
      return {data:league.id,error:null};
    }
    return {data:name==='is_league_admin'?currentUser==='owner'||currentUser==='assistant':[],error:null};
    });
    const query = Object.assign(request, { order: () => query, range: () => query, abortSignal: () => request });
    return query;
  },
  functions:{invoke:async()=>({data:null,error:Object.assign(new Error('Edge Function returned a non-2xx status code'),{
    context:Response.json({error:'Activate the league and season before starting or advancing its ladder'},{status:400}),
  })})},channel:()=>{const c={on:()=>c,subscribe:()=>c};return c},removeChannel:async()=>{},
};
