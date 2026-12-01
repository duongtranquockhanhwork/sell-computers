// Motion with GSAP. Three kinds only, each with a purpose:
//  - the hero arrives once on load (headline, then what to do, then the deal photo settles),
//  - each page's main content fades and rises a few pixels when the route changes,
//  - numbers that change (cart totals, the cart count) tween or nudge so the change is seen.
// Nothing moves on scroll and nothing loops. Under "reduce motion" everything stays still.
import { Fragment, useRef } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { vnd } from './format';

gsap.registerPlugin(useGSAP);

// One easing curve and a few durations for the whole store.
export const EASE = 'power3.out';
const MOTION_OK = '(prefers-reduced-motion: no-preference)';

// Runs fn only when the user has not asked for reduced motion; reverted with the scope.
function whenMotionOk(fn) {
  const mm = gsap.matchMedia();
  mm.add(MOTION_OK, fn);
  return () => mm.revert();
}

// Hero entrance: words rise out of their line masks, then the lead and buttons fade up,
// while the deal photograph settles from 1.05 to 1. About one second, once per visit.
export function useHeroEntrance(scope) {
  useGSAP(() => whenMotionOk(() => {
    const tl = gsap.timeline({ defaults: { ease: EASE } });
    tl.from('[data-hero-word]', { yPercent: 110, duration: 0.7, stagger: 0.035 })
      .from('[data-hero-follow]', { y: 12, autoAlpha: 0, duration: 0.52, stagger: 0.06 }, '-=0.45')
      .from('[data-hero-photo]', { scale: 1.05, duration: 1.1 }, 0);
  }), { scope });
}

// Splits a headline into word masks for useHeroEntrance; the text stays real and selectable.
export function HeroWords({ text }) {
  // The space sits between the masks: inside an inline-block it would collapse.
  return text.split(' ').map((w, i) => (
    <Fragment key={i}>{i > 0 && ' '}<span className="hero-word"><span data-hero-word>{w}</span></span></Fragment>
  ));
}

// The page content fades and rises 8px when the route changes. Not on the first load,
// where the hero has its own entrance: one entrance per screen.
export function usePageEnter(scope, key) {
  const first = useRef(true);
  useGSAP(() => {
    if (first.current) { first.current = false; return undefined; }
    return whenMotionOk(() => {
      gsap.from(scope.current, { y: 8, autoAlpha: 0, duration: 0.35, ease: EASE, clearProps: 'all' });
    });
  }, { scope, dependencies: [key], revertOnUpdate: true });
}

// A money amount that tweens from its previous value to the new one.
export function AnimatedVnd({ value, className }) {
  const ref = useRef(null);
  const shown = useRef(Number(value) || 0);
  useGSAP(() => {
    const el = ref.current;
    const to = Number(value) || 0;
    const from = shown.current;
    shown.current = to;
    if (from === to || !window.matchMedia(MOTION_OK).matches) { el.textContent = vnd(to); return; }
    const state = { v: from };
    gsap.to(state, { v: to, duration: 0.45, ease: EASE, onUpdate: () => { el.textContent = vnd(state.v); } });
  }, { dependencies: [value] });
  return <span ref={ref} className={className}>{vnd(value)}</span>;
}

// A small count badge that nudges up once when the count grows (cart, wish list).
export function CountBadge({ count, className = 'count' }) {
  const ref = useRef(null);
  const last = useRef(count);
  useGSAP(() => {
    if (count > last.current && ref.current && window.matchMedia(MOTION_OK).matches) {
      gsap.fromTo(ref.current, { y: -4, scale: 1.15 }, { y: 0, scale: 1, duration: 0.35, ease: EASE });
    }
    last.current = count;
  }, { dependencies: [count] });
  if (!count) return null;
  return <span ref={ref} className={className}>{count}</span>;
}
