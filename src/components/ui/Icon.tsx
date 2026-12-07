import type { SVGProps } from 'react';

const ICONS = {
  plane: <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"></path>,
  refresh: <><path d="M21 12a9 9 0 1 1-2.6-6.4"></path><path d="M21 4v5h-5"></path></>,
  list: <><rect x="4" y="4" width="16" height="16" rx="4"></rect><path d="M8 9h8M8 13h8M8 17h5"></path></>,
  clock: <><circle cx="12" cy="12" r="8"></circle><path d="M12 8v4l3 2"></path></>,
  wallet: <><rect x="3" y="6" width="18" height="13" rx="3"></rect><path d="M3 10h18M7 15h3"></path></>,
  card: <><rect x="3" y="6" width="18" height="13" rx="3"></rect><path d="M3 10h18"></path></>,
  warn: <><path d="M12 4 2.8 19.5h18.4z"></path><path d="M12 10v4M12 17h.01"></path></>,
  info: <><circle cx="12" cy="12" r="8"></circle><path d="M12 8v5M12 16h.01"></path></>,
  search: <><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></>,
  close: <path d="M6 6l12 12M18 6 6 18"></path>,
  chevron: <path d="m9 6 6 6-6 6"></path>,
  check: <path d="m5 12 4.5 4.5L19 7"></path>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></>,
  unlock: <><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 7.5-2"></path></>,
  pin: <><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></>,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6"></path>,
  plus: <path d="M12 5v14M5 12h14"></path>,
  bag: <><rect x="6" y="7" width="12" height="13" rx="2"></rect><path d="M9 7V4h6v3"></path></>,
  refund: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path></>,
  chat: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"></path><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"></path></>,
  globe: <><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"></path></>,
  mic: <><rect x="9" y="2" width="6" height="12" rx="3"></rect><path d="M5 10a7 7 0 0 0 14 0"></path><path d="M12 17v4"></path></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"></rect>,
  bed: <path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8M2 16h20M6 10V6h5v4"></path>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-5-5L5 21"></path></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></>,
  sun: <><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></>,
  cloud: <path d="M17.5 19H8a5 5 0 1 1 1.3-9.8A6 6 0 0 1 21 11.5 3.8 3.8 0 0 1 17.5 19z"></path>,
  rain: <><path d="M17.5 15H8a5 5 0 1 1 1.3-9.8A6 6 0 0 1 21 7.5 3.8 3.8 0 0 1 17.5 15z"></path><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"></path></>,
  snow: <><path d="M17.5 15H8a5 5 0 1 1 1.3-9.8A6 6 0 0 1 21 7.5 3.8 3.8 0 0 1 17.5 15z"></path><path d="M8 19h.01M12 21h.01M16 19h.01"></path></>,
  storm: <><path d="M17.5 15H8a5 5 0 1 1 1.3-9.8A6 6 0 0 1 21 7.5 3.8 3.8 0 0 1 17.5 15z"></path><path d="m12 15-2 4h4l-2 4"></path></>,
  moon: <path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"></path>,
  share: <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"></path>,
} as const;

export type IconName = keyof typeof ICONS;

type Props = SVGProps<SVGSVGElement> & {
  /** Named icon; or pass `d` for a single custom path. */
  name?: IconName;
  d?: string;
  size?: number;
};

export function Icon({ name, d, size = 18, className, ...rest }: Props) {
  return (
    <svg className={className ? 'ic ' + className : 'ic'} width={size} height={size} viewBox="0 0 24 24" {...rest}>
      {name ? ICONS[name] : <path d={d}></path>}
    </svg>
  );
}
