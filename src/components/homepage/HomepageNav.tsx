import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, ArrowRight } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CourtArtwork } from "@/components/layout/CourtArtwork";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { marketingLinks, memberLinks, SIGNUP_URL } from "./marketingContent";
import "./marketing.css";
import { isSkillAssessmentEnabled } from '@/lib/skill/featureFlag';

interface HomepageNavProps {
  isLoggedIn: boolean;
  playerPage?: boolean;
}

export const HomepageNav = ({ isLoggedIn, playerPage }: HomepageNavProps) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const assessmentFirst = !playerPage && !isLoggedIn && isSkillAssessmentEnabled();
  const links = isLoggedIn ? memberLinks : marketingLinks;
  const primaryHref = isLoggedIn ? "/player/dashboard" : assessmentFirst ? '/skill-assessment?source=nav' : SIGNUP_URL;
  const primaryLabel = isLoggedIn ? "Dashboard" : assessmentFirst ? 'Free assessment' : "Join PULSE";

  return (
    <header className="mkt-nav">
      <div className="mkt-container mkt-nav-inner">
        <Link to="/" className="mkt-logo-link" aria-label="PULSE home"><Logo compact className="mkt-logo" /></Link>
        <nav className="mkt-desktop-nav" aria-label="Main navigation">{links.map(link => <Link key={link.href} to={link.href}>{link.label}</Link>)}</nav>
        <div className="mkt-nav-actions">
          <div className="mkt-theme-toggle"><ThemeToggle /></div>
          {!isLoggedIn && <Link to="/auth" className="mkt-sign-in">Sign in</Link>}
          <Link className="mkt-button mkt-button-ink mkt-nav-join" to={primaryHref}>{primaryLabel}<ArrowRight aria-hidden="true" /></Link>
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild><button type="button" className="mkt-menu-trigger" aria-label="Open navigation menu"><Menu aria-hidden="true" /></button></SheetTrigger>
            <SheetContent className="mkt-mobile-menu menu-panel">
              <div className="menu-band">
                <CourtArtwork />
                <SheetTitle>Explore PULSE</SheetTitle>
                <SheetDescription className="sr-only">Pickleball for players and organizers</SheetDescription>
              </div>
              <div className="mkt-menu-links">
              <nav aria-label="Mobile navigation">
                <SheetClose asChild><Link to="/players#invite">Have an invite?<ArrowRight aria-hidden="true" /></Link></SheetClose>
                {assessmentFirst && <SheetClose asChild><Link to={SIGNUP_URL}>Create your free account<ArrowRight aria-hidden="true" /></Link></SheetClose>}
                {links.map(link => <SheetClose asChild key={link.href}><Link to={link.href}>{link.label}<ArrowRight aria-hidden="true" /></Link></SheetClose>)}
              </nav>
              <SheetClose asChild><Link className="mkt-button mkt-button-gold" to={primaryHref}>{isLoggedIn ? "Open your dashboard" : assessmentFirst ? 'Take my free assessment' : "Create your free account"}<ArrowRight aria-hidden="true" /></Link></SheetClose>
              {isLoggedIn ? <SheetClose asChild><Link className="mkt-mobile-account" to="/player/profile">Profile & settings</Link></SheetClose> : <SheetClose asChild><Link className="mkt-mobile-account" to="/auth">Already a member? Sign in</Link></SheetClose>}
              <div className="mkt-mobile-theme"><span>Light and dark mode</span><ThemeToggle /></div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
};
