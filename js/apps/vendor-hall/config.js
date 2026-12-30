// Vocabulary for the Vendor Hall app. Change these freely; stored records keep their
// key, so renaming a label is safe.

export const FOLLOW_UP_DAYS = 7; // ticking a follow-up on the sticky note sets the next one this far out
export const STALE_DAYS = 14;    // someone you're talking to, with nothing scheduled and no contact for this long

// `active` = a conversation is under way, so it can go quiet.
export const VENDOR_STATUSES = {
  not_contacted: { label: 'Not contacted', tone: 'neutral' },
  contacted: { label: 'Contacted', tone: 'info', active: true },
  meeting_set: { label: 'Meeting set', tone: 'warn', active: true },
  interested: { label: 'Interested', tone: 'good', active: true },
  signed: { label: 'Signed', tone: 'done' },
  not_interested: { label: 'Not interested', tone: 'bad' },
};

export const LOCATION_STATUSES = {
  found: { label: 'Found', tone: 'neutral' },
  contacted: { label: 'Contacted', tone: 'info', active: true },
  tour_set: { label: 'Tour set', tone: 'warn', active: true },
  shortlisted: { label: 'Shortlisted', tone: 'good', active: true },
  negotiating: { label: 'Negotiating', tone: 'good', active: true },
  chosen: { label: 'Chosen', tone: 'done' },
  ruled_out: { label: 'Ruled out', tone: 'bad' },
};

export const SPOTS = { permanent: 'Permanent', temporary: 'Temporary', either: 'Either / undecided' };

export const ACTIVITY_KINDS = {
  email: '✉️ Email',
  message: '💬 Message',
  call: '📞 Call',
  visit: '🚶 Stopped by',
  meeting: '🤝 Meeting',
  tour: '🔑 Tour',
  note: '📝 Note',
  status: '➡️ Status change',
};

// Suggestions (you can type anything; ones you've used are suggested too).
export const CATEGORIES = ['Food', 'Coffee & tea', 'Bakery', 'Dessert', 'Bar / drinks', 'Produce', 'Vintage & thrift', 'Clothing', 'Jewelry', 'Art & prints', 'Crafts', 'Books', 'Records', 'Plants & flowers', 'Games & collectibles', 'Home goods', 'Beauty', 'Services'];
export const PLACE_KINDS = ['Warehouse', 'Storefront', 'Former big-box store', 'Mall space', 'Industrial', 'Historic building', 'Church / hall', 'Market building', 'Land / new build'];
export const FEATURES = ['Parking', 'Foot traffic', 'Transit nearby', 'Outdoor space', 'Kitchen / venting', 'Restrooms', 'Loading access', 'Step-free access', 'Natural light', 'Zoned for food & retail', 'Alcohol license possible'];
export const AREAS = ['Concept', 'Money', 'Legal & permits', 'Location', 'Vendors', 'Design & seating', 'Marketing', 'Events'];
export const TOPICS = ['Ideas', 'Layout & seating', 'Vendor mix', 'Money', 'Legal & permits', 'Events', 'Halls to learn from'];

// "Add a starter checklist" on the To-dos tab: [what, area].
export const STARTER_TASKS = [
  ['Write one page on what the hall is, and who it is for', 'Concept'],
  ['Visit other halls and markets, and note what works', 'Concept'],
  ['Estimate start-up costs, monthly costs, and vendor rent', 'Money'],
  ['Look into funding: savings, loans, grants, and partners', 'Money'],
  ['Set up the business, and find a lawyer and an accountant', 'Legal & permits'],
  ['Ask the city about zoning, occupancy, and health permits', 'Legal & permits'],
  ['Get quotes for liability and property insurance', 'Legal & permits'],
  ['List the must-haves for a building', 'Location'],
  ['Make a wish list of permanent vendors to reach out to', 'Vendors'],
  ['Draft the permanent vendor agreement, and the temporary one', 'Vendors'],
  ['Sketch a floor plan: stalls, seating, restrooms, and storage', 'Design & seating'],
  ['Pick a name, and claim the web address and social accounts', 'Marketing'],
  ['Run a pop-up market to test the idea', 'Events'],
];
