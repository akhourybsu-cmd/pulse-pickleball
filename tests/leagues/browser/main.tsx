import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,Routes,Route,useNavigate} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {TooltipProvider} from '@/components/ui/tooltip';
import {Toaster} from 'sonner';
import { PulseActivityBar } from '@/components/ui/PulseActivityBar';
import {ThemeProvider} from 'next-themes';
import PlayerLeagues from '@/pages/player/PlayerLeagues';
import JoinLeagueByCode from '@/pages/player/JoinLeagueByCode';
import AdminLeagueDetail from '@/pages/admin/AdminLeagueDetail';
import PlayerLeagueDetail from '@/pages/player/PlayerLeagueDetail';
import {CreateLeagueDialog} from '@/components/leagues/CreateLeagueDialog';
import {QaAuth} from './stub';
import '@/index.css';

const params=new URLSearchParams(window.location.search);
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
export function Preview(){const [user,setUser]=useState(params.has('member')?'player':params.has('assistant')?'assistant':'owner');const navigate=useNavigate();return <QaAuth user={user}>
  <div className="flex flex-wrap gap-2 bg-slate-900 p-3 text-white text-xs"><strong className="w-full">ISOLATED QA · fictional data, no live backend</strong>
    <button className="rounded border p-2" onClick={()=>{setUser('owner');navigate('/player/leagues/league/manage')}}>Organizer preview</button>
    <button className="rounded border p-2" onClick={()=>{setUser('player');navigate('/player/leagues/league')}}>Member preview</button>
  </div>
  <Routes><Route path="/player/leagues" element={<PlayerLeagues/>}/><Route path="/player/leagues/create" element={<CreateLeagueDialog open onOpenChange={()=>{}}/>}/><Route path="/player/leagues/join/:code" element={<JoinLeagueByCode/>}/><Route path="/player/leagues/:leagueId/manage" element={<AdminLeagueDetail/>}/><Route path="/player/leagues/:leagueId" element={<PlayerLeagueDetail/>}/></Routes>
  <Toaster/><PulseActivityBar/>
</QaAuth>}
const initialTab=params.get('tab') || (params.has('ladder')?'ladder':'seasons');
const route=params.has("hub") ? "/player/leagues"+(params.has("discover")?"?view=discover":"")
  : params.has("invite") ? "/player/leagues/join/ELEVENO26"
  : params.has('create') ? "/player/leagues/create" : params.has('member') && !params.has('manage')
  ? '/player/leagues/league'+window.location.hash
  : '/player/leagues/league/manage?tab='+initialTab+(params.has('fresh')?'&season=fresh':'');
createRoot(document.getElementById('root')!).render(<ThemeProvider attribute="class" storageKey="league-qa-theme" enableSystem={false} defaultTheme={params.has('dark') ? "dark" : "light"}><QueryClientProvider client={client}><TooltipProvider><MemoryRouter initialEntries={[route]}><Preview/></MemoryRouter></TooltipProvider></QueryClientProvider></ThemeProvider>);
