// Shared motion settings: one place for easing, timing and the reduced-motion switch.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';

gsap.registerPlugin(ScrollTrigger, MotionPathPlugin, Draggable, InertiaPlugin);

/** The visitor asked for less motion: big moves off, simple fades only. */
export const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** No hover (phones, tablets): no custom cursor, tilt or magnetic buttons. */
export const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;

export const EASE = 'power3.out';
export const EXPO = 'expo.out';
/** Reveal length and stagger, kept consistent everywhere (0.6–1.2s, 0.05–0.08s). */
export const DUR = 1;
export const STAGGER = 0.06;

gsap.defaults({ ease: EASE, duration: DUR });

export { gsap, ScrollTrigger, Draggable };

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel));

/** Plays a looping timeline only while its element is on screen (keeps the page at 60fps). */
export function playWhileVisible(el: Element, tl: gsap.core.Timeline | gsap.core.Tween): void {
  tl.pause();
  ScrollTrigger.create({
    trigger: el,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
  });
}
