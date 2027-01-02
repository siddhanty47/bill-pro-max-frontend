/** The stops of Look around. `id` is the `data-look` of the real button the ring goes around. */
export type Stop = { id: string; title: string; text: string };

export const PHONE_STOPS: Stop[] = [
  { id: 'home', title: 'Home', text: 'Your money and what needs you today.' },
  { id: 'new', title: 'New', text: 'Make a challan, bill or payment from any page.' },
  {
    id: 'assistant',
    title: 'Assistant',
    text: 'Ask or tell it in your own words, or send a photo of a challan. It asks before bigger changes.',
  },
  { id: 'menu', title: 'Menu', text: 'Every page, your settings, and Learn with short guides.' },
];

export const DESKTOP_STOPS: Stop[] = [
  {
    id: 'menu',
    title: 'Pages',
    text: 'Yard is what you own and who has it. Paperwork is challans, bills and money.',
  },
  { id: 'search', title: 'Search', text: 'Find any party, item or bill. Press Ctrl K or ⌘K.' },
  {
    id: 'assistant',
    title: 'Assistant',
    text: 'Ask or tell it in your own words, or send a photo of a challan. It asks before bigger changes.',
  },
  { id: 'business', title: 'Your business', text: 'Settings, and switching between businesses.' },
];
