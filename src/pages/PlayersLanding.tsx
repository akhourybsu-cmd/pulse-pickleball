import publicPages from "@/lib/publicPages.json";
import { MeasurementChoice } from '@/components/MeasurementChoice';
import { HomepageNav, HomepageFooter } from "@/components/homepage";
import { PageSEO } from "@/components/seo/PageSEO";
import {
  PlayerHero,
  WhyPulseSection,
  CoreFeaturesSection,
  HowItWorksPlayer,
  UseCasesSection,
  FinalConversionSection,
} from "@/components/players-landing";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const PlayersLanding = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) setIsLoggedIn(true);
    };
    checkAuth();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <PageSEO {...publicPages.players} />
      <HomepageNav isLoggedIn={isLoggedIn} />
      <main>
        <PlayerHero />
        {!isLoggedIn && <div className="px-4"><MeasurementChoice /></div>}
        <WhyPulseSection />
        <CoreFeaturesSection />
        <HowItWorksPlayer />
        <UseCasesSection />
        <FinalConversionSection />
      </main>
      <HomepageFooter />
    </div>
  );
};

export default PlayersLanding;
