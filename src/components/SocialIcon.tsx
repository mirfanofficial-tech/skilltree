import type { CommunityPlatform } from '@/types';

const TILES: Record<CommunityPlatform, string> = {
  whatsapp: 'bg-[#00d66b]',
  youtube: 'bg-[#ff0000]',
  tiktok: 'bg-black',
  instagram: 'bg-[linear-gradient(45deg,#feda75,#fa7e1e_25%,#d62976_55%,#962fbf_75%,#4f5bd5)]',
  facebook: 'bg-[#1877f2]',
};

const TIKTOK = 'M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5M14 4c.4 2.6 2.2 4.4 5 4.7';

function Glyph({ platform }: { platform: CommunityPlatform }) {
  if (platform === 'whatsapp') {
    return (
      <>
        <path d="M3 21l1.4-4.9A9 9 0 1 1 8 19.6Z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
        <path
          d="M9.2 7.6c.3 0 .6 0 .8.5l.8 1.9c.1.3-.4.9-.7 1.2.8 1.6 2 2.7 3.6 3.5.3-.3.8-1 1.1-.9l1.9.9c.3.2.2 1.2-.5 1.8-.7.7-1.8.9-3 .5-3.2-1-5.6-3.7-6.2-5.6-.4-1.4.2-2.6 1-3.4.3-.3.7-.4 1.2-.4Z"
          fill="#fff"
        />
      </>
    );
  }
  if (platform === 'youtube') return <path d="M9 7.500v9l8-4.500Z" fill="#fff" />;
  if (platform === 'tiktok') {
    return (
      <g fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d={TIKTOK} stroke="#25f4ee" transform="translate(-.7 -.5)" />
        <path d={TIKTOK} stroke="#fe2c55" transform="translate(.7 .5)" />
        <path d={TIKTOK} stroke="#fff" />
      </g>
    );
  }
  if (platform === 'instagram') {
    return (
      <g fill="none" stroke="#fff" strokeWidth="1.9">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.2" cy="6.8" r=".6" fill="#fff" />
      </g>
    );
  }
  return <path d="M13.5 21v-8h2.700l.4-3.100h-3.100v-2c0-.9.3-1.5 1.6-1.500h1.700V3.600q-.8-.1-2-.1c-2.5 0-4 1.4-4 4.100v2.300H8.100V13h2.700v8Z" fill="#fff" />;
}

/** Brand-coloured square tile for a community channel. */
export function SocialIcon({ platform }: { platform: CommunityPlatform }) {
  return (
    <span className={`flex h-24 w-24 items-center justify-center rounded-2xl ${TILES[platform]}`}>
      <svg viewBox="0 0 24 24" className="h-14 w-14" aria-hidden="true">
        <Glyph platform={platform} />
      </svg>
    </span>
  );
}
