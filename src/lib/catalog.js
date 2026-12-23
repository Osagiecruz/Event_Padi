// Starter catalog used by both the mobile app and the web app.
// Events are generated relative to today so they always stay "upcoming".

const at = (days, hour = 18) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export const CATEGORIES = [
  { name: 'All', icon: 'apps-outline' },
  { name: 'Music', icon: 'musical-notes-outline' },
  { name: 'Technology', icon: 'hardware-chip-outline' },
  { name: 'Art', icon: 'color-palette-outline' },
  { name: 'Food', icon: 'restaurant-outline' },
  { name: 'Sports', icon: 'football-outline' },
  { name: 'Business', icon: 'briefcase-outline' },
  { name: 'Wellness', icon: 'leaf-outline' },
];

// Interests and hobbies shown at sign-up. Each one points to event categories
// and words so the home feed can rank events for each person.
export const INTERESTS = [
  { name: 'Live music', category: ['Music'], keywords: ['concert', 'music', 'festival', 'dj', 'afrobeat', 'amapiano', 'live'], icon: 'musical-notes-outline' },
  { name: 'Dance', category: ['Music'], keywords: ['dance', 'party', 'amapiano', 'night out'], icon: 'body-outline' },
  { name: 'Tech & startups', category: ['Technology', 'Business'], keywords: ['tech', 'ai', 'developer', 'software', 'cloud', 'startup', 'pitch', 'react'], icon: 'hardware-chip-outline' },
  { name: 'Gaming', category: ['Technology'], keywords: ['game', 'gaming', 'esports', 'console'], icon: 'game-controller-outline' },
  { name: 'Art & design', category: ['Art'], keywords: ['art', 'paint', 'design', 'gallery', 'exhibition', 'sculpture'], icon: 'color-palette-outline' },
  { name: 'Photography', category: ['Art'], keywords: ['photo', 'camera', 'exhibition', 'film'], icon: 'camera-outline' },
  { name: 'Film & cinema', category: ['Art'], keywords: ['film', 'cinema', 'movie', 'screening'], icon: 'film-outline' },
  { name: 'Books & writing', category: ['Art'], keywords: ['book', 'read', 'writing', 'poetry', 'author'], icon: 'book-outline' },
  { name: 'Food & cooking', category: ['Food'], keywords: ['food', 'taste', 'chef', 'cooking', 'jollof', 'grill', 'kitchen'], icon: 'restaurant-outline' },
  { name: 'Sports & fitness', category: ['Sports'], keywords: ['sport', 'run', 'marathon', 'football', 'fitness', 'match', 'race'], icon: 'football-outline' },
  { name: 'Travel & outdoors', category: ['Sports', 'Community'], keywords: ['travel', 'hike', 'outdoor', 'garden', 'city', 'trail', 'tour'], icon: 'map-outline' },
  { name: 'Wellness & mindfulness', category: ['Wellness'], keywords: ['yoga', 'wellness', 'breath', 'calm', 'health', 'mindful'], icon: 'leaf-outline' },
  { name: 'Business & networking', category: ['Business'], keywords: ['business', 'network', 'founder', 'invest', 'pitch', 'startup', 'freelance'], icon: 'briefcase-outline' },
  { name: 'Community & volunteering', category: ['Community'], keywords: ['community', 'volunteer', 'meet', 'charity', 'cause'], icon: 'people-outline' },
  { name: 'Fashion & style', category: ['Art'], keywords: ['fashion', 'style', 'design', 'runway'], icon: 'shirt-outline' },
  { name: 'Nightlife & parties', category: ['Music', 'Community'], keywords: ['night', 'party', 'club', 'festival', 'dj'], icon: 'sparkles-outline' },
];

// How well one event fits the interests picked at sign-up. Category matches
// weigh more than keyword matches.
export function eventInterestScore(event, selected = []) {
  if (!event || !selected?.length) return 0;
  const picked = INTERESTS.filter((item) => selected.includes(item.name));
  if (!picked.length) return 0;
  const text = `${event.title || ''} ${event.description || ''} ${event.tag || ''} ${event.category || ''}`.toLowerCase();
  let score = 0;
  picked.forEach((item) => {
    if (item.category.includes(event.category)) score += 2;
    item.keywords.forEach((word) => {
      if (text.includes(word)) score += 1;
    });
  });
  return score;
}

// Events with a matching interest come first. Other events keep their date
// order so people can still find everything else.
export function sortByInterests(events = [], selected = []) {
  return events
    .map((event, index) => ({ event, index, score: eventInterestScore(event, selected) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.event);
}

// Names of the chosen interests that match one event. Cards use this to show
// a small "For you" tag and explain why an event is recommended.
export function matchedInterestNames(event, selected = []) {
  if (!event || !selected?.length) return [];
  const picked = INTERESTS.filter((item) => selected.includes(item.name));
  const text = `${event.title || ''} ${event.description || ''} ${event.tag || ''} ${event.category || ''}`.toLowerCase();
  return picked
    .filter((item) => item.category.includes(event.category) || item.keywords.some((word) => text.includes(word)))
    .map((item) => item.name);
}

// Time filters for Discover. They work with the user's interests, so matching
// events still come first inside the chosen time range.
export const WHEN_FILTERS = [
  { key: 'any', label: 'Any time' },
  { key: 'today', label: 'Today' },
  { key: 'weekend', label: 'This weekend' },
  { key: 'week', label: 'This week' },
];

export function eventDayDiff(dateISO) {
  const date = new Date(dateISO);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return Math.round((day.getTime() - today.getTime()) / 86400000);
}

export function eventWhenLabel(dateISO) {
  const diff = eventDayDiff(dateISO);
  if (diff === null) return '';
  if (diff < 0) return 'Past event';
  if (diff === 0) return 'Happening today';
  if (diff === 1) return 'Happening tomorrow';
  if (diff <= 7) return `In ${diff} days`;
  if (diff <= 14) return 'Next week';
  return `In ${Math.ceil(diff / 7)} weeks`;
}

export function matchesWhen(dateISO, when = 'any') {
  if (!when || when === 'any') return true;
  const date = new Date(dateISO);
  if (Number.isNaN(date.getTime())) return false;
  const diff = eventDayDiff(dateISO);
  if (when === 'today') return diff === 0;
  if (when === 'week') return diff >= 0 && diff <= 7;
  if (when === 'weekend') {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    if (now.getDay() === 0) return diff === 0;
    const sat = new Date(now);
    sat.setDate(sat.getDate() + ((6 - now.getDay() + 7) % 7));
    const end = new Date(sat);
    end.setDate(end.getDate() + 1);
    end.setHours(23, 59, 59, 999);
    return date.getTime() >= sat.getTime() && date.getTime() <= end.getTime();
  }
  return true;
}


// Real photos and videos used across the app. Every category has a cover photo
// so cards and chips never fall back to generic emoji or icons.
const photo = (id) => `https://images.unsplash.com/photo-${id}?w=800&q=70&auto=format&fit=crop`;

export const CATEGORY_IMAGES = {
  Music: photo('1493225457124-a3eb161ffa5f'),
  Technology: photo('1518770660439-4636190af475'),
  Art: photo('1513364776144-60967b0f800f'),
  Food: photo('1504674900247-0877df9cc836'),
  Sports: photo('1461896836934-ffe607ba8211'),
  Business: photo('1556761175-b413da4baf72'),
  Wellness: photo('1544367567-0f2fcb009e0b'),
  Community: photo('1529156069898-49953e39b3ac'),
  Default: photo('1492684223066-81342ee5ff30'),
};

export function coverFor(category) {
  return CATEGORY_IMAGES[category] || CATEGORY_IMAGES.Default;
}

// Slides for the welcome screen. Images and videos fade into each other.
export const SEED_SLIDES = [
  {
    id: 'slide-1',
    type: 'video',
    url: 'https://videos.pexels.com/video-files/2022395/2022395-hd_1280_720_30fps.mp4',
    title: 'Find your next night out',
    subtitle: 'Concerts, festivals and live shows near you.',
  },
  {
    id: 'slide-2',
    type: 'image',
    url: photo('1540575467063-178a50c2df87'),
    title: 'Meet people who show up',
    subtitle: 'Join real event chats before the day.',
  },
  {
    id: 'slide-3',
    type: 'video',
    url: 'https://videos.pexels.com/video-files/2795750/2795750-hd_1920_1080_25fps.mp4',
    title: 'Art, food and culture',
    subtitle: 'Explore what your city has to offer.',
  },
  {
    id: 'slide-4',
    type: 'image',
    url: photo('1519671482749-fd09be7ccebf'),
    title: 'Gather your people',
    subtitle: 'Events and communities, all in one place.',
  },
];

export const CITIES = ['All Cities', 'Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Enugu', 'Online'];

export const SEED_EVENTS = [
  {
    id: 'seed-1',
    title: 'Lagos Sound Wave Festival',
    category: 'Music',
    coverImage: photo('1493225457124-a3eb161ffa5f'),
    media: [
      { type: 'image', url: photo('1493225457124-a3eb161ffa5f') },
      { type: 'image', url: photo('1514525253161-7a46d19cd819') },
      { type: 'image', url: photo('1501281668745-f7f57925c3b4') },
      { type: 'video', url: 'https://videos.pexels.com/video-files/2022395/2022395-hd_1280_720_30fps.mp4' },
    ],
    dateISO: at(3, 17),
    time: '5:00 PM - 11:00 PM',
    venue: 'Eko Atlantic Waterfront',
    city: 'Lagos',
    description:
      'Two stages, twenty artists and one night of Afrobeats, amapiano and alté. Come early for the food village and stay for the headline set by the water.',
    price: 15000,
    tag: 'Popular',
    isOnline: false,
    organizers: [
      { name: 'Sound Wave Live', role: 'Lead Organizer' },
      { name: 'Eko Events', role: 'Co-Organizer' },
    ],
    schedule: [
      { time: '5:00 PM', title: 'Gates open and food village' },
      { time: '6:30 PM', title: 'Opening acts' },
      { time: '8:00 PM', title: 'Amapiano DJ set' },
      { time: '9:30 PM', title: 'Headline performance' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-2',
    title: 'Future Stack Conference',
    category: 'Technology',
    coverImage: photo('1518770660439-4636190af475'),
    media: [
      { type: 'image', url: photo('1518770660439-4636190af475') },
      { type: 'image', url: photo('1540575467063-178a50c2df87') },
      { type: 'video', url: 'https://videos.pexels.com/video-files/852421/852421-hd_1920_1080_30fps.mp4' },
    ],
    dateISO: at(7, 9),
    time: '9:00 AM - 5:00 PM',
    venue: 'Landmark Centre',
    city: 'Lagos',
    description:
      'A full day of talks and hands-on labs on AI products, mobile development and cloud engineering. Meet builders from across West Africa and leave with practical ideas you can ship.',
    price: 25000,
    tag: 'Tech',
    isOnline: false,
    organizers: [
      { name: 'EventPadi Tech', role: 'Lead Organizer' },
      { name: 'Stack Labs', role: 'Co-Organizer' },
    ],
    schedule: [
      { time: '9:00 AM', title: 'Registration and breakfast' },
      { time: '10:00 AM', title: 'Keynote: Building for the next billion' },
      { time: '11:30 AM', title: 'Panel: Shipping AI products safely' },
      { time: '2:00 PM', title: 'Hands-on lab: Mobile with Firebase' },
      { time: '4:00 PM', title: 'Demo showcase and closing' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-3',
    title: 'Afro Art & Culture Expo',
    category: 'Art',
    coverImage: photo('1513364776144-60967b0f800f'),
    media: [
      { type: 'image', url: photo('1513364776144-60967b0f800f') },
      { type: 'image', url: photo('1531058020387-3be344556be6') },
      { type: 'video', url: 'https://videos.pexels.com/video-files/2795750/2795750-hd_1920_1080_25fps.mp4' },
    ],
    dateISO: at(12, 11),
    time: '11:00 AM - 7:00 PM',
    venue: 'Nike Art Gallery',
    city: 'Lagos',
    description:
      'An open exhibition of paintings, sculpture, textiles and photography from emerging Nigerian artists. Talk to the artists, join a live painting session and take home a print.',
    price: 0,
    tag: 'Free',
    isOnline: false,
    organizers: [{ name: 'Nike Art Foundation', role: 'Organizer' }],
    schedule: [
      { time: '11:00 AM', title: 'Gallery doors open' },
      { time: '1:00 PM', title: 'Artist panel and Q&A' },
      { time: '4:00 PM', title: 'Live painting session' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-4',
    title: 'Taste of Naija Food Fair',
    category: 'Food',
    coverImage: photo('1504674900247-0877df9cc836'),
    media: [
      { type: 'image', url: photo('1504674900247-0877df9cc836') },
      { type: 'image', url: photo('1414235077428-338989a2e8c0') },
    ],
    dateISO: at(16, 12),
    time: '12:00 PM - 8:00 PM',
    venue: 'Millennium Park',
    city: 'Abuja',
    description:
      'Fifty local chefs and street food vendors under one roof. Taste jollof from different regions, learn grilling tips in the live kitchen and vote for your favourite plate.',
    price: 5000,
    tag: 'Food',
    isOnline: false,
    organizers: [{ name: 'Naija Flavours', role: 'Organizer' }],
    schedule: [
      { time: '12:00 PM', title: 'Market opens' },
      { time: '2:00 PM', title: 'Live cooking class' },
      { time: '5:00 PM', title: 'Jollof cook-off final' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-5',
    title: 'Abuja City Marathon',
    category: 'Sports',
    coverImage: photo('1461896836934-ffe607ba8211'),
    media: [
      { type: 'image', url: photo('1461896836934-ffe607ba8211') },
      { type: 'image', url: photo('1476480862126-209bfaa8edc8') },
      { type: 'video', url: 'https://videos.pexels.com/video-files/4763824/4763824-hd_1920_1080_24fps.mp4' },
    ],
    dateISO: at(21, 6),
    time: '6:00 AM - 12:00 PM',
    venue: 'Eagle Square',
    city: 'Abuja',
    description:
      'Run for a cause in the 5km, 10km or half marathon routes. Every registration supports youth sports programmes in local schools.',
    price: 3000,
    tag: 'Sports',
    isOnline: false,
    organizers: [{ name: 'Abuja Runners Club', role: 'Organizer' }],
    schedule: [
      { time: '6:00 AM', title: 'Warm-up and kit pickup' },
      { time: '6:30 AM', title: 'Half marathon start' },
      { time: '7:00 AM', title: '10km and 5km start' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-6',
    title: 'Startup Pitch Night',
    category: 'Business',
    coverImage: photo('1556761175-b413da4baf72'),
    media: [
      { type: 'image', url: photo('1556761175-b413da4baf72') },
      { type: 'image', url: photo('1552664730-d307ca884978') },
    ],
    dateISO: at(26, 18),
    time: '6:00 PM - 9:00 PM',
    venue: 'Yaba Innovation Hub',
    city: 'Lagos',
    description:
      'Six early-stage founders pitch to a room of investors, mentors and fellow builders. Stick around after the pitches for open networking and drinks.',
    price: 0,
    tag: 'Free',
    isOnline: false,
    organizers: [{ name: 'Yaba Builders', role: 'Organizer' }],
    schedule: [
      { time: '6:00 PM', title: 'Arrival and networking' },
      { time: '7:00 PM', title: 'Founder pitches' },
      { time: '8:30 PM', title: 'Feedback and open networking' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-7',
    title: 'Sunrise Yoga Retreat',
    category: 'Wellness',
    coverImage: photo('1544367567-0f2fcb009e0b'),
    media: [
      { type: 'image', url: photo('1544367567-0f2fcb009e0b') },
    ],
    dateISO: at(31, 7),
    time: '7:00 AM - 11:00 AM',
    venue: 'Agodi Gardens',
    city: 'Ibadan',
    description:
      'A slow morning of guided yoga, breathing sessions and a healthy breakfast in the garden. Mats are provided, just bring comfortable clothes.',
    price: 7500,
    tag: 'Wellness',
    isOnline: false,
    organizers: [{ name: 'Calm Circle', role: 'Organizer' }],
    schedule: [
      { time: '7:00 AM', title: 'Gentle yoga flow' },
      { time: '8:30 AM', title: 'Guided breathing session' },
      { time: '9:30 AM', title: 'Garden breakfast' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-8',
    title: 'Port Harcourt Tech Meetup',
    category: 'Technology',
    coverImage: photo('1505373877841-8d25f7d46678'),
    media: [
      { type: 'image', url: photo('1505373877841-8d25f7d46678') },
      { type: 'image', url: photo('1517245386807-bb43f82c33c4') },
      { type: 'video', url: 'https://videos.pexels.com/video-files/3209828/3209828-hd_1920_1080_25fps.mp4' },
    ],
    dateISO: at(38, 17),
    time: '5:00 PM - 8:00 PM',
    venue: 'Genesis Innovation Hub',
    city: 'Port Harcourt',
    description:
      'Monthly meetup for developers, designers and data folks in the Garden City. This month: building real products with React Native and Firebase.',
    price: 0,
    tag: 'Meetup',
    isOnline: false,
    organizers: [{ name: 'PH Devs', role: 'Organizer' }],
    schedule: [
      { time: '5:00 PM', title: 'Welcome and snacks' },
      { time: '5:30 PM', title: 'Talk: React Native in production' },
      { time: '6:30 PM', title: 'Lightning demos' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-9',
    title: 'Online Freelancing Masterclass',
    category: 'Business',
    coverImage: photo('1552664730-d307ca884978'),
    media: [
      { type: 'image', url: photo('1552664730-d307ca884978') },
      { type: 'image', url: photo('1556761175-b413da4baf72') },
      { type: 'video', url: 'https://videos.pexels.com/video-files/1721294/1721294-hd_1280_720_25fps.mp4' },
    ],
    dateISO: at(45, 16),
    time: '4:00 PM - 6:00 PM',
    venue: 'Live on Zoom',
    city: 'Online',
    description:
      'Learn how to find clients, price your work and run projects smoothly as a freelancer. Includes a question and answer session and a free template pack.',
    price: 4000,
    tag: 'Online',
    isOnline: true,
    organizers: [{ name: 'Freelance Naija', role: 'Organizer' }],
    schedule: [
      { time: '4:00 PM', title: 'Finding your first clients' },
      { time: '5:00 PM', title: 'Pricing and proposals' },
      { time: '5:30 PM', title: 'Live Q&A' },
    ],
    createdBy: 'seed',
  },
  {
    id: 'seed-10',
    title: 'Enugu Indie Film Night',
    category: 'Art',
    coverImage: photo('1545205597-3d9d02c29597'),
    media: [
      { type: 'image', url: photo('1545205597-3d9d02c29597') },
      { type: 'image', url: photo('1485846234645-a62644f84728') },
    ],
    dateISO: at(52, 18),
    time: '6:00 PM - 10:00 PM',
    venue: 'Nike Lake Resort',
    city: 'Enugu',
    description:
      'A screening of five short films by independent Nigerian directors, followed by a conversation with the filmmakers. Popcorn is on us.',
    price: 2500,
    tag: 'Film',
    isOnline: false,
    organizers: [{ name: 'Coal City Film Club', role: 'Organizer' }],
    schedule: [
      { time: '6:00 PM', title: 'Doors open' },
      { time: '6:30 PM', title: 'Short film screenings' },
      { time: '8:30 PM', title: 'Filmmaker Q&A' },
    ],
    createdBy: 'seed',
  },
];

export const SEED_GROUPS = [
  {
    id: 'group-1',
    name: 'Tech Innovators',
    subtitle: 'Builders and product people',
    description:
      'A group for developers, designers and product managers who want to learn and ship together. We share resources, job openings and meet at tech events.',
    category: 'Technology',
    coverImage: photo('1529156069898-49953e39b3ac'),
    rules: ['Be respectful', 'Stay on topic', 'Share useful resources', 'No spam'],
    createdBy: 'seed',
  },
  {
    id: 'group-2',
    name: 'Music Lovers Naija',
    subtitle: 'Concerts and new sounds',
    description:
      'Find concert buddies, swap playlists and hear about shows before tickets sell out. All genres welcome.',
    category: 'Music',
    coverImage: photo('1514525253161-7a46d19cd819'),
    rules: ['Be kind', 'No ticket scalping', 'Credit artists'],
    createdBy: 'seed',
  },
  {
    id: 'group-3',
    name: 'Weekend Hikers',
    subtitle: 'Trails around Nigeria',
    description:
      'We plan monthly hikes, share safety tips and arrange car pools. Beginners are always welcome.',
    category: 'Sports',
    coverImage: photo('1476480862126-209bfaa8edc8'),
    rules: ['Leave no trace', 'Stick with the group', 'Bring water'],
    createdBy: 'seed',
  },
  {
    id: 'group-4',
    name: 'Foodie Explorers',
    subtitle: 'Local flavours and food fairs',
    description:
      'For everyone who plans trips around food. Discover new spots and meet people at food fairs.',
    category: 'Food',
    coverImage: photo('1504674900247-0877df9cc836'),
    rules: ['Share honest reviews', 'Be respectful to vendors'],
    createdBy: 'seed',
  },
  {
    id: 'group-5',
    name: 'Book Club',
    subtitle: 'One book, one meetup',
    description:
      'We read one book a month and meet to talk about it. Fiction, non-fiction and everything in between.',
    category: 'Art',
    coverImage: photo('1485846234645-a62644f84728'),
    rules: ['No spoilers before the meetup', 'Respect all opinions'],
    createdBy: 'seed',
  },
  {
    id: 'group-6',
    name: 'Startup Founders Network',
    subtitle: 'Pitch, learn and grow',
    description:
      'A support network for founders and aspiring founders. Share wins, ask hard questions and find collaborators.',
    category: 'Business',
    coverImage: photo('1556761175-b413da4baf72'),
    rules: ['What is shared here stays here', 'Help before you sell'],
    createdBy: 'seed',
  },
];
