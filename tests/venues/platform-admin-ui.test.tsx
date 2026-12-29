import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { accessChangeError, tierLabel, type PlatformVenue } from '@/lib/admin/platformAdmin';
import { ADMIN_NAVIGATION } from '@/components/admin/adminNavigation';
import { sampleUsage } from '../admin/browser/usage';
import { AdminGuard } from '@/components/guards/AdminGuard';
import AdminDashboard from '@/pages/AdminDashboard';
import { VenueVerificationDialog } from '@/components/admin/VenueVerificationDialog';
import { VenueAccessEditor } from '@/pages/AdminVenues';

const state=vi.hoisted(()=>({access:'granted',fetched:true,bounced:0,isError:false,user:'admin',overview:{account_email:'admin@example.com',pending_requests:3,needs_info:2,venues:12,unverified_venues:4,recent_actions:[]}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
vi.mock('@/hooks/useAuthState',()=>({useAuthState:()=>({user:state.user?{id:state.user}:null,loading:false,isAuthenticated:!!state.user})}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    const results: Record<string, unknown> = {
      'platform-admin-access': state.access,
      'platform-admin': state.overview,
      'admin-launch-health': { campaigns: [], email: { sent: 3, delivered: 2, bounced: state.bounced } },
      'admin-usage': sampleUsage(30, false),
    };
    return { data: results[queryKey[0]], isPending: false, isFetchedAfterMount: state.fetched, isError: state.isError, refetch: vi.fn() };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('react-router-dom',()=>({Link:({to,children,...props}: React.ComponentProps<"a"> & { to: string })=><a href={to} {...props}>{children}</a>,Navigate:({to}: React.ComponentProps<"a"> & { to: string })=><span>Redirect:{to}</span>,useLocation:()=>({pathname:'/admin'}),useSearchParams:()=>[new URLSearchParams(),vi.fn()]}));
vi.mock('@/components/ThemeToggle',()=>({ThemeToggle:()=>null}));
vi.mock('@/components/Logo',()=>({Logo:()=> <span>PULSE</span>}));
vi.mock('@/components/ui/sheet',()=>({Sheet:()=>null,SheetContent:()=>null,SheetDescription:()=>null,SheetHeader:()=>null,SheetTitle:()=>null,SheetTrigger:()=>null}));
vi.mock('@/components/ui/dialog',()=>({Dialog:({children}: React.PropsWithChildren)=><div>{children}</div>,DialogContent:({children,...props}: React.ComponentProps<"div">)=><div {...props}>{children}</div>,DialogHeader:({children,...props}: React.ComponentProps<"div">)=><div {...props}>{children}</div>,DialogTitle:({children,...props}: React.ComponentProps<"div">)=><h2 {...props}>{children}</h2>,DialogDescription:({children}: React.PropsWithChildren)=><p>{children}</p>}));
const venue:PlatformVenue={id:'venue',name:'Venue with a long name',city:'Boston',state:'MA',owner_id:'owner',owner_name:'Venue Owner',owner_email:'owner@example.com',group_id:'group',is_active:true,is_published:true,verification_approved_at:'2026-01-01',verification_approved_by:'admin',private_sample:false,modules:[],booking:false,facility:false};
const note='Complimentary onboarding access has been approved.';
beforeEach(()=>{state.access='granted';state.fetched=true;state.bounced=0;state.isError=false;state.user='admin';});
describe('platform portal presentation',()=>{
 it('keeps primary navigation focused and archived tools out of the main menu',()=>{
   expect(ADMIN_NAVIGATION.map(n=>n.href)).toContain('/admin/venues');
   expect(ADMIN_NAVIGATION.map(n=>n.href)).toContain('/admin/venue-requests');
   expect(ADMIN_NAVIGATION.map(n=>n.href)).not.toContain('/admin/pairing');
   expect(ADMIN_NAVIGATION.map(n=>n.href)).not.toContain('/admin/biometrics');
   expect(ADMIN_NAVIGATION.map(n=>n.href)).not.toContain('/admin/manage');
 });
 it('shows approval and venue queues with a single accessible page heading',()=>{
   const html=renderToStaticMarkup(<AdminDashboard/>);
   expect(html.match(/<h1/g)).toHaveLength(1);
   expect(html).toContain('Needs your attention');expect(html).toContain('Waiting on applicant');
   expect(html).toContain('not a paid subscription');expect(html).toContain('minmax(0,1fr)');
 });
 it('separates participation and activity and only alerts on email problems',()=>{
   const html=renderToStaticMarkup(<AdminDashboard/>);
   expect(html).toContain('Engaged players by day');
   expect(html).toContain('On the court');
   expect(html).toContain('Account access');
   expect(html).not.toContain('Review system health');
   state.bounced=1;
   expect(renderToStaticMarkup(<AdminDashboard/>)).toContain('Email issues · 1');
 });
 it('shows a bounded explicit access review and cannot save without confirmation',()=>{
   const html=renderToStaticMarkup(<VenueAccessEditor venue={venue} onClose={vi.fn()} onSaved={async()=>{}}/>);
   expect(html).toContain('max-h-[90dvh]');expect(html).toContain('w-[calc(100%-1rem)]');
   expect(html).toContain('included access—not a billing change');expect(html).toMatch(/disabled=""[^>]*>Confirm access change/);
 });
 it('requires an explicit grant before rendering protected children',()=>{
   const render=()=>renderToStaticMarkup(<AdminGuard><span>SECRET</span></AdminGuard>);
   expect(render()).toContain('SECRET');
   state.fetched=false;
   expect(render()).toContain('Checking platform access');
   expect(render()).not.toContain('SECRET');
   state.fetched=true;
   state.access='setup';
   expect(render()).toContain('Set up email verification');
   expect(render()).toContain('/player/profile/security');
   expect(render()).not.toContain('SECRET');
   state.access='unexpected';
   expect(render()).toContain('/player/dashboard');
 });
 it('does not mount admin children on denied access, failures or sign-out',()=>{
   state.access='denied';expect(renderToStaticMarkup(<AdminGuard><span>SECRET</span></AdminGuard>)).not.toContain('SECRET');
   state.isError=true;expect(renderToStaticMarkup(<AdminGuard><span>SECRET</span></AdminGuard>)).toContain('Retry access check');
   state.user='';expect(renderToStaticMarkup(<AdminGuard><span>SECRET</span></AdminGuard>)).toContain('/auth');
   const source=readFileSync('src/components/guards/AdminGuard.tsx','utf8');
   expect(source).toContain("['platform-admin-access', user?.id]");
 });
 it('keeps all new routes behind AdminGuard',()=>{
   const routes=readFileSync('src/App.tsx','utf8');
   for(const route of ['venues','activity','legacy-tools'])expect(routes).toMatch(new RegExp('path="/admin/'+route+'"\\s+element=\\{\\s*<AdminGuard>'));
 });
});
describe('feature access validation',()=>{
 it('maps only the established venue features to readable access levels',()=>{
   expect(tierLabel(false,false)).toBe('Free community');expect(tierLabel(true,false)).toBe('Court booking');expect(tierLabel(false,true)).toBe('Facility tools');expect(tierLabel(true,true)).toBe('Both features');
 });
 it('permits optional short notes and requires a future finite expiry',()=>{
   expect(accessChangeError(venue,['court_booking'],'','')).toBeNull();
   expect(accessChangeError(venue,['court_booking'],'OK','')).toBeNull();
   expect(accessChangeError(venue,['court_booking'],'x'.repeat(2001),'')).toContain('2,000');
   expect(accessChangeError(venue,['court_booking'],note,'invalid')).toContain('future');
   expect(accessChangeError(venue,['court_booking'],note,'2020-01-01')).toContain('future');
   expect(accessChangeError(venue,['court_booking'],note,'2099-01-01')).toBeNull();
 });
 it('locks samples and unverified upgrades, but permits removing unverified grants',()=>{
   expect(accessChangeError({...venue,private_sample:true},[],note,'')).toContain('sample');
   expect(accessChangeError({...venue,verification_approved_at:null},['court_booking'],note,'')).toContain('ownership');
   expect(accessChangeError({...venue,verification_approved_at:null},[],note,'')).toBeNull();
 });
 it('cannot use tier controls to cancel or reactivate a Stripe subscription',()=>{
   const paid={...venue,modules:[{module_key:'court_booking' as const,source:'subscription',enabled:true,expires_at:'2099-01-01',updated_at:'2026-01-01'}]};
   expect(accessChangeError(paid,[],note,'')).toContain('Stripe');
   expect(accessChangeError(paid,['court_booking'],note,'')).toBeNull();
   expect(accessChangeError({...paid,modules:[{...paid.modules[0],enabled:false}]},['court_booking'],note,'')).toContain('Stripe');
 });
});


it('shows existing owner verification with an optional note and one confirmation',()=>{
 const html=renderToStaticMarkup(<VenueVerificationDialog venue={venue} onClose={vi.fn()} onSaved={async()=>{}}/>);
 expect(html).toContain('Venue Owner');expect(html).toContain('Decision note (optional)');expect(html).toContain('No new application or contact fields');
 expect(html).toMatch(/disabled=""[^>]*>Verify ownership/);expect(html).not.toContain('minLength');
});
