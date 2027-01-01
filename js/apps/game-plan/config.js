// Starting sections, statuses, and the guided questions.

// Yours to change in the app; the list you end up with is a synced setting.
export const DEFAULT_AREAS = [{ id: 'business', name: 'Business and career' }, { id: 'money', name: 'Money' }];

export const STATUSES = { open: 'Not started', active: 'Working on it', waiting: 'Waiting', done: 'Done', parked: 'Parked' };
export const CLOSED = ['done', 'parked']; // nothing comes due

export const QUESTIONS = {
  why: ['Why does this matter?', 'What would it change for you?'],
  blocked: ['What’s in the way?', 'Funding, time, skills… and a way around each'],
  small: ['What’s the smallest first step?', 'Something you could do this week, with little or no money'],
  finish: ['What does done look like?', 'How will you know you got there?'],
};

// The optional calculator, for anything that costs or earns money.
export const CALC = { needed: 'Money to get started', have: 'Saved or raised so far', income: 'Income per month', costs: 'Costs per month' };

// Offered on an empty app.
export const STARTERS = [
  { type: 'idea', name: 'Astra Retrieval', area: 'business', status: 'waiting' },
  { type: 'idea', name: 'Apply to traditional jobs', area: 'business' },
  { type: 'goal', name: 'Grow my net worth', area: 'money' },
];

export const CHECKIN_DAYS = 30; // ask for a goal's latest number this often
