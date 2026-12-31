// 도구모음 아이콘: 24칸 격자에 직접 그린 평면 도안
import type { JSX } from 'preact';

const K = '#1c242b';
const P: Record<string, JSX.Element> = {
  menu: (
    <>
      <path d="M4 5h13l3 3v11H4z" fill="#5b86b5" stroke={K} />
      <path d="M8 5v5h8V5z" fill="#d9e4ee" stroke={K} />
      <path d="M7 13h10v6H7z" fill="#f5efe0" stroke={K} />
      <path d="M9 15.5h6M9 17.5h4" stroke={K} />
    </>
  ),
  pause: <path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="#f4f0e4" stroke={K} />,
  play: <path d="M7 4l12 8-12 8z" fill="#8fd05a" stroke={K} />,
  play2: <path d="M3 5l8.5 7L3 19zM12 5l8.5 7L12 19z" fill="#f2c33c" stroke={K} />,
  play3: <path d="M2 6l6 6-6 6zM9 6l6 6-6 6zM16 6l6 6-6 6z" fill="#ef7f3a" stroke={K} />,
  rotl: (
    <>
      <path d="M12 6a7 7 0 1 1-6.6 4.8" fill="none" stroke={K} stroke-width="4.4" />
      <path d="M12 6a7 7 0 1 1-6.6 4.8" fill="none" stroke="#7fc4e8" stroke-width="2.2" />
      <path d="M13 1.5v9L6.5 6z" fill="#7fc4e8" stroke={K} />
    </>
  ),
  rotr: (
    <>
      <path d="M12 6a7 7 0 1 0 6.6 4.8" fill="none" stroke={K} stroke-width="4.4" />
      <path d="M12 6a7 7 0 1 0 6.6 4.8" fill="none" stroke="#7fc4e8" stroke-width="2.2" />
      <path d="M11 1.5v9L17.500 6z" fill="#7fc4e8" stroke={K} />
    </>
  ),
  flowview: (
    <>
      <path d="M2 15h7l3-6h10" fill="none" stroke={K} stroke-width="5" />
      <path d="M2 15h7l3-6h10" fill="none" stroke="#f0973c" stroke-width="2.600" />
      <path d="M16 4.500l6.500 4.500-6.500 4.500z" fill="#f0973c" stroke={K} />
    </>
  ),
  label: (
    <>
      <path d="M3 5h18v10h-7l-2 4-2-4H3z" fill="#f5efe0" stroke={K} />
      <path d="M6.500 8.500h11M6.500 11.500h7" stroke={K} />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="5" fill="#f7c843" stroke={K} />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="#f7c843" stroke-width="2" />
    </>
  ),
  moon: <path d="M15 3a9.500 9.500 0 1 0 6 13.500A8 8 0 0 1 15 3z" fill="#cfd8ff" stroke={K} />,
  build: (
    <>
      <path d="M4 20V11l5-3v3l5-3v3l5-3v12z" fill="#c86a3c" stroke={K} />
      <path d="M16.500 9.500V3h3v6" fill="#8d99a5" stroke={K} />
      <path d="M7 14h2v2.500H7zM11.500 14h2v2.500h-2zM16 14h2v2.500h-2z" fill="#ffe08a" stroke={K} stroke-width=".7" />
    </>
  ),
  road: (
    <>
      <path d="M8 3h8l5 18H3z" fill="#69737c" stroke={K} />
      <path d="M12 4.500v3M12 10v3.500M12 16v4" stroke="#ffe08a" stroke-width="1.800" />
    </>
  ),
  doze: (
    <>
      <path d="M7 8h7l3 4v4H7z" fill="#f0b62f" stroke={K} />
      <path d="M9 9.500h4v3H9z" fill="#cfe6f2" stroke={K} stroke-width=".8" />
      <path d="M6 16h12a2.200 2.200 0 0 1 0 4.500H6A2.200 2.200 0 0 1 6 16z" fill="#4a535b" stroke={K} />
      <path d="M2 10c1.500 3 1.500 7 0 10.500h3V10z" fill="#b9c2ca" stroke={K} />
    </>
  ),
  flow: (
    <>
      <path d="M6 7h6v10h6" fill="none" stroke={K} stroke-width="3.600" />
      <path d="M6 7h6v10h6" fill="none" stroke="#f0973c" stroke-width="1.600" />
      <path d="M2 4h7v6H2zM15 14h7v6h-7z" fill="#5b86b5" stroke={K} />
      <path d="M15 4h7v6h-7z" fill="#c86a3c" stroke={K} />
    </>
  ),
  plan: (
    <>
      <path d="M4 4h16v16H4z" fill="#f5efe0" stroke={K} />
      <path d="M7 16V11M11 16V7M15 16v-3.500" stroke="#257de0" stroke-width="2.600" />
      <path d="M6 17.500h12" stroke={K} />
    </>
  ),
  orders: (
    <>
      <path d="M5 3h11l3 3v15H5z" fill="#f5efe0" stroke={K} />
      <path d="M8 8h8M8 11h8M8 14h5" stroke={K} />
      <circle cx="16" cy="17" r="3.600" fill="#d9483b" stroke={K} />
      <path d="M14.300 17l1.200 1.200 2.200-2.400" fill="none" stroke="#fff" stroke-width="1.300" />
    </>
  ),
  market: (
    <>
      <path d="M3 4h18v16H3z" fill="#20303c" stroke={K} />
      <path d="M5 16l4-5 3 3 4-7 3 3" fill="none" stroke="#8fd05a" stroke-width="2" />
    </>
  ),
  buy: (
    <>
      <path d="M2 14h20l-3 6H5z" fill="#a33a2c" stroke={K} />
      <path d="M6 14c1-4 3-5 5-5s4 1 5 5z" fill="#7d5a42" stroke={K} />
      <path d="M17 14V7h3v7" fill="#f5efe0" stroke={K} />
    </>
  ),
  finance: (
    <>
      <ellipse cx="9" cy="17" rx="6" ry="2.800" fill="#d79a22" stroke={K} />
      <path d="M3 14v3M15 14v3" stroke={K} />
      <ellipse cx="9" cy="14" rx="6" ry="2.800" fill="#f2c33c" stroke={K} />
      <ellipse cx="15" cy="9.500" rx="6" ry="2.800" fill="#d79a22" stroke={K} />
      <path d="M9 6.500v3M21 6.500v3" stroke={K} />
      <ellipse cx="15" cy="6.500" rx="6" ry="2.800" fill="#f2c33c" stroke={K} />
    </>
  ),
  energy: <path d="M13 2L4 14h6l-2 8 10-13h-6z" fill="#f7c843" stroke={K} />,
  research: (
    <>
      <path d="M9 3h6v2h-1v5l5 8.500a1.700 1.700 0 0 1-1.500 2.500h-11A1.700 1.700 0 0 1 5 18.500L10 10V5H9z" fill="#dcebf3" stroke={K} />
      <path d="M8 14.500h8l2.500 4.500a1 1 0 0 1-1 1.300h-11a1 1 0 0 1-1-1.300z" fill="#4fb6a4" />
    </>
  ),
  staff: (
    <>
      <path d="M5 21c0-5 3-7 7-7s7 2 7 7z" fill="#ef7f3a" stroke={K} />
      <circle cx="12" cy="10.500" r="4" fill="#f3c9a0" stroke={K} />
      <path d="M6.500 9.500a5.500 5.500 0 0 1 11 0z" fill="#f7d23f" stroke={K} />
    </>
  ),
  wiki: (
    <>
      <path d="M12 6c-2-2-5-2.500-9-2.500v15c4 0 7 .5 9 2.500 2-2 5-2.500 9-2.500v-15c-4 0-7 .5-9 2.500z" fill="#f5efe0" stroke={K} />
      <path d="M12 6v15" stroke={K} />
      <path d="M5.500 8c1.500 0 3 .3 4 .8M5.500 11.500c1.500 0 3 .3 4 .8M18.500 8c-1.500 0-3 .3-4 .8M18.500 11.500c-1.500 0-3 .3-4 .8" stroke="#a5543c" fill="none" />
    </>
  ),
  portfolio: (
    <>
      <path d="M2 5.500h20v13H2z" fill="#d9b25a" stroke={K} />
      <path d="M4.300 7.800h.01M19.700 7.800h.01M4.300 16.200h.01M19.700 16.200h.01" stroke={K} stroke-width="1.800" stroke-linecap="round" />
      <circle cx="8.700" cy="12" r="2.900" fill="#f5efe0" stroke={K} />
      <path d="M8.700 10.500v3M7.200 12h3" stroke={K} stroke-width=".9" />
      <path d="M13.500 10.300h5M13.500 13.700h3.500" stroke={K} stroke-width="1.500" />
    </>
  ),
  goals: (
    <>
      <path d="M7 3h10v6a5 5 0 0 1-10 0z" fill="#f2c33c" stroke={K} />
      <path d="M7 5H3.500c0 3 1.500 5 4 5M17 5h3.500c0 3-1.500 5-4 5" fill="none" stroke={K} stroke-width="1.500" />
      <path d="M10.500 14h3v3h-3zM8 17h8v3.500H8z" fill="#a5743c" stroke={K} />
    </>
  ),
  news: (
    <>
      <path d="M3 5h15v15H5a2 2 0 0 1-2-2z" fill="#f5efe0" stroke={K} />
      <path d="M18 8h3v10a2 2 0 0 1-3 0z" fill="#d6cdb6" stroke={K} />
      <path d="M6 8h9v3H6zM6 13.500h9M6 16.500h6" fill="#8d99a5" stroke={K} stroke-width=".9" />
    </>
  ),
  advice: (
    <>
      <path d="M3 4h18v12h-9l-4 4.500V16H3z" fill="#fff6d8" stroke={K} />
      <path d="M12 6.500v5" stroke="#d9483b" stroke-width="2.400" />
      <circle cx="12" cy="13.700" r="1.200" fill="#d9483b" />
    </>
  ),
  map: (
    <>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="#a7c98a" stroke={K} />
      <path d="M9 4v14M15 6v14" stroke={K} />
      <path d="M15 6l6-2v14l-6 2z" fill="#6fb3cc" stroke={K} />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" fill="#5b86b5" stroke={K} />
      <path d="M9 9.500a3 3 0 1 1 4 2.800c-.8.4-1 .8-1 1.900" fill="none" stroke="#fff" stroke-width="2" />
      <circle cx="12" cy="17.200" r="1.300" fill="#fff" />
    </>
  ),
  raw: (
    <>
      <path d="M2 19l6-10 5 7 3-4 6 7z" fill="#8c4a35" stroke={K} />
      <path d="M3 5h9M12 5v5" stroke="#f0b62f" stroke-width="2" />
    </>
  ),
  iron: (
    <>
      <path d="M9 3h6l1 5 2 5v7H6v-7l2-5z" fill="#8a5a3a" stroke={K} />
      <path d="M8 15h8v5H8z" fill="#ff8a2a" stroke={K} />
    </>
  ),
  steel: (
    <>
      <path d="M5 7h14l-2 13H7z" fill="#5a6a78" stroke={K} />
      <path d="M5.500 7.500h13l-.6 4H6.100z" fill="#ffb347" stroke={K} />
      <path d="M12 2v5" stroke={K} stroke-width="2" />
    </>
  ),
  roll: (
    <>
      <circle cx="12" cy="7" r="4.500" fill="#aab7c2" stroke={K} />
      <circle cx="12" cy="18" r="4.500" fill="#aab7c2" stroke={K} />
      <path d="M1.500 10.500h10l11 1.200v1.600l-11 1.200h-10z" fill="#ff7a2a" stroke={K} stroke-width=".9" />
    </>
  ),
  util: <path d="M13 2L4 14h6l-2 8 10-13h-6z" fill="#f7c843" stroke={K} />,
  support: (
    <>
      <path d="M4 9l8-6 8 6v12H4z" fill="#dcd2ba" stroke={K} />
      <path d="M10 12h4v9h-4z" fill="#5b86b5" stroke={K} />
    </>
  ),
  scenery: (
    <>
      <path d="M11 14h2v7h-2z" fill="#6b4a2f" stroke={K} />
      <circle cx="12" cy="9" r="6.500" fill="#6fae4a" stroke={K} />
    </>
  ),
  close: <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" />,
  goto: (
    <>
      <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2" />
    </>
  ),
  power: <path d="M12 3v9M7 6.500a7.500 7.500 0 1 0 10 0" fill="none" stroke="currentColor" stroke-width="2.600" />,
  trash: <path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" />,
  book: <path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" fill="none" stroke="currentColor" stroke-width="1.800" />,
  wrench: <path d="M20 6a5 5 0 0 1-6.500 6L7 19a2 2 0 0 1-3-3l7-6.500A5 5 0 0 1 17 3l-3 3 1 3 3 1z" fill="none" stroke="currentColor" stroke-width="1.900" />,
};

export function Icon({ id, size }: { id: string; size?: string }) {
  return (
    <svg class="ico" viewBox="0 0 24 24" style={size ? { width: size, height: size } : undefined} stroke-width="1.100" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">
      {P[id]}
    </svg>
  );
}
