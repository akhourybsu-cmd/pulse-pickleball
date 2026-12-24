import { useState, useEffect, useId, useRef } from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { ChevronDown, ChevronLeft, ChevronRight, Radio } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import "./event.css";

interface ScheduleRoundCarouselProps {
  totalRounds: number;
  /** Saved round numbers, including gaps after historical schedule changes. */
  roundNumbers?: number[];
  currentRound?: number;
  liveRound?: number;
  onViewRound?: (round: number) => void;
  courtsForRound?: (round: number) => number[];
  children: (roundNo: number, isActive: boolean) => React.ReactNode;
}

export function ScheduleRoundCarousel({
  totalRounds,
  roundNumbers,
  currentRound = 1,
  liveRound,
  onViewRound,
  courtsForRound,
  children,
}: ScheduleRoundCarouselProps) {
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const roundSelectId = useId();
  const rounds = roundNumbers ?? Array.from({ length: totalRounds }, (_, i) => i + 1);
  const matchingIndex = rounds.findIndex(round => round >= currentRound);
  const startIndex = Math.max(0, matchingIndex < 0 ? rounds.length - 1 : matchingIndex);
  const [selectedSlide, setCurrentSlide] = useState(startIndex);
  const currentSlide = Math.max(0, Math.min(selectedSlide, rounds.length - 1));
  const reducedMotion = useReducedMotion();

  // Keep the Embla options stable when a user swipes. Changing startIndex
  // after every selection reinitializes the carousel during the gesture.
  const initialIndex = useRef(startIndex);
  const container = useRef<HTMLDivElement>(null);
  const selection = useRef({ rounds, onViewRound });
  useEffect(() => { selection.current = { rounds, onViewRound }; });
  const displayedRound = rounds[currentSlide];
  const courts = displayedRound == null ? [] : courtsForRound?.(displayedRound) ?? [];
  const jumpToCourt = (number: number) => {
    const court = container.current?.querySelector<HTMLElement>(
      `[aria-hidden="false"] [data-court="${number}"]`,
    );
    if (!court) return;
    court.focus({ preventScroll: true });
    court.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  };

  // Track current slide
  useEffect(() => {
    if (!carouselApi) return;

    const syncIndex = () => setCurrentSlide(carouselApi.selectedScrollSnap());
    const onSelect = () => {
      syncIndex();
      const { rounds, onViewRound } = selection.current;
      const selected = rounds[carouselApi.selectedScrollSnap()];
      if (selected != null) onViewRound?.(selected);
    };
    carouselApi.on("select", onSelect);
    carouselApi.on("reInit", syncIndex);
    return () => {
      carouselApi.off("select", onSelect);
      carouselApi.off("reInit", syncIndex);
    };
  }, [carouselApi]);

  useEffect(() => {
    if (carouselApi && carouselApi.selectedScrollSnap() !== startIndex) {
      carouselApi.scrollTo(startIndex, !!reducedMotion);
    }
  }, [carouselApi, currentRound, startIndex, reducedMotion]);

  // Changing rounds from the sticky toolbar should reveal the first court,
  // even when the previous round was scrolled down to its last court.
  const previousRound = useRef(displayedRound);
  useEffect(() => {
    if (previousRound.current === displayedRound) return;
    previousRound.current = displayedRound;
    const root = container.current;
    const toolbar = root?.querySelector(".rr-round-toolbar");
    if (root && toolbar && root.getBoundingClientRect().top < toolbar.getBoundingClientRect().top - 2) {
      root.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [displayedRound]);

  if (rounds.length === 0) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, y: reducedMotion ? 0 : 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      ref={container}
      className="rr-round-browser"
    >
      <div className="rr-round-toolbar">
        <div className="rr-round-switcher">
          <button type="button" aria-label="Previous round" disabled={currentSlide === 0}
            onClick={() => carouselApi?.scrollPrev(!!reducedMotion)}><ChevronLeft aria-hidden /></button>
          <label className="rr-round-choice" htmlFor={roundSelectId}>
            <span aria-hidden>Round {displayedRound}</span>
            {displayedRound === liveRound && <span className="rr-live-dot">Live</span>}
            <ChevronDown aria-hidden />
            <select id={roundSelectId} aria-label="Choose round" value={displayedRound}
              onChange={event => carouselApi?.scrollTo(rounds.indexOf(Number(event.target.value)), !!reducedMotion)}>
              {rounds.map(round => <option key={round} value={round}>Round {round}{round === liveRound ? " · Live" : ""}</option>)}
            </select>
          </label>
          <span className="sr-only" aria-live="polite" aria-atomic="true">Round {displayedRound}, {currentSlide + 1} of {rounds.length}</span>
          <button type="button" aria-label="Next round" disabled={currentSlide === rounds.length - 1}
            onClick={() => carouselApi?.scrollNext(!!reducedMotion)}><ChevronRight aria-hidden /></button>
        </div>
        {liveRound != null && liveRound !== displayedRound && rounds.includes(liveRound) && (
          <button type="button" className="rr-return-live" onClick={() => carouselApi?.scrollTo(rounds.indexOf(liveRound), !!reducedMotion)}
            aria-label={`Back to live round ${liveRound}`}><Radio aria-hidden />Live · {liveRound}</button>
        )}
        {courts.length > 2 && (
          <label className="rr-round-choice rr-court-choice">
            Court <ChevronDown aria-hidden />
            <select aria-label="Jump to court" value="" onChange={event => jumpToCourt(Number(event.target.value))}>
              <option value="" disabled>Jump to court</option>
              {courts.map(court => <option key={court} value={court}>Court {court}</option>)}
            </select>
          </label>
        )}
      </div>
      <Carousel
        setApi={setCarouselApi}
        opts={{ align: "start", loop: false, startIndex: initialIndex.current }}
        className="rr-schedule-carousel w-full"
      >
        <CarouselContent className="-ml-0">
          {rounds.map((roundNo, index) => (
            <CarouselItem key={roundNo} className="pl-0" aria-label={`Round ${roundNo}`} aria-hidden={index !== currentSlide} {...(index !== currentSlide ? { inert: "" } : {})}>
              {/* Keep every slide for swipe geometry, but only mount nearby cards. */}
              {Math.abs(index - currentSlide) <= 1 && <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2 }}
              >
                {children(roundNo, index === currentSlide)}
              </motion.div>}
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
    </motion.div>
  );
}
