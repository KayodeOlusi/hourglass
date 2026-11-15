import type { LinkPlatform } from '@/services/types';

// Host → platform, the one table for working out which app a link belongs to (matches the server's
// list). Join will use it to deep-link into the installed app; adding an app is a one-line change.
const PLATFORM_HOSTS: [LinkPlatform, string[]][] = [
  ['zoom', ['zoom.us', 'zoom.com']],
  ['meet', ['meet.google.com']],
  ['teams', ['teams.microsoft.com', 'teams.live.com']],
  ['webex', ['webex.com']],
];

function detectPlatform(link?: string | null): LinkPlatform | null {
  if (!link) return null;
  let host: string;
  try {
    host = new URL(link).hostname.toLowerCase();
  } catch {
    return 'other';
  }
  const match = PLATFORM_HOSTS.find(([, hosts]) => hosts.some((known) => host === known || host.endsWith(`.${known}`)));
  return match ? match[0] : 'other';
}

const PLATFORM_LABELS: Record<LinkPlatform, string> = {
  zoom: 'Zoom',
  meet: 'Google Meet',
  teams: 'Teams',
  webex: 'Webex',
  other: 'Online',
};

// What the event card shows next to the video icon.
function platformLabel(platform: LinkPlatform | null) {
  return platform ? PLATFORM_LABELS[platform] : 'Online';
}

// The link without its scheme, for display (meet.google.com/pdr-revw).
function displayLink(link: string) {
  return link.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export { detectPlatform, platformLabel, displayLink };
