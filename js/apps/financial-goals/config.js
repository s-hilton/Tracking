// Kinds of ideas, stages, the questions each kind asks, and suggested steps.

export const STAGES = {
  idea: 'Idea',
  building: 'Building it out',
  waiting: 'Waiting on funding',
  active: 'In motion',
  done: 'Done',
  parked: 'Parked',
};
// Stages where nothing comes due.
export const CLOSED = ['done', 'parked'];

// Every question an idea's page can ask. A kind lists the ones it uses.
export const SECTIONS = {
  what: ['The idea', 'What is it, in a few sentences?'],
  why: ['Why do it', 'What would it change for you?'],
  customers: ['Who pays, and for what', 'Who are the first customers, and what would they buy?'],
  blocked: ['What’s in the way', 'Funding, time, skills, approvals… and a way around each'],
  small: ['Smallest first version', 'What could you do now, with little or no money, to test it?'],
  roles: ['Roles and companies', 'What are you applying for, and where?'],
  musts: ['Pay and must-haves', 'The least you’d accept, benefits, location, and hours'],
  pitch: ['Resume and pitch', 'What to highlight, and any gaps to close'],
  source: ['Where the money comes from', 'Paycheck, side income, cutting a cost…'],
  rules: ['How much, how often, and where', 'For example, a set amount into an index fund each payday'],
  risks: ['Risks', 'What could go wrong, and what would you do?'],
};

// needed/have/income/costs are the labels of the numbers; leave one out to hide it.
// payback: the money to start is spent, so show how long it takes to earn back.
const spend = { needed: 'Money to get started', have: 'Saved or raised so far', income: 'Income per month', costs: 'Costs per month' };
export const KINDS = {
  business: {
    label: 'Business', icon: '🏢', numbers: spend, payback: true,
    sections: ['what', 'why', 'customers', 'blocked', 'small', 'risks'],
    steps: ['Write a one-page plan', 'List everything it costs to get started', 'Talk to 5 possible customers', 'List every way to fund it', 'Choose the smallest version to launch first'],
  },
  job: {
    label: 'Job', icon: '💼', numbers: { income: 'Take-home pay per month', costs: 'Work costs per month' },
    sections: ['roles', 'musts', 'pitch', 'why', 'blocked'],
    steps: ['Update resume', 'Update LinkedIn', 'List 20 companies to apply to', 'Send the first 5 applications', 'Ask 3 people for a referral'],
  },
  growth: {
    label: 'Net worth', icon: '📈', numbers: { needed: 'Amount to put in', have: 'Put in so far', income: 'Expected gain per month', costs: 'Fees per month' },
    sections: ['what', 'source', 'rules', 'risks'],
    steps: ['List everything you own and owe', 'Set a monthly budget', 'Choose an emergency fund amount', 'Set up an automatic transfer', 'Make a plan for any debt'],
  },
  side: {
    label: 'Side income', icon: '🛠️', numbers: spend, payback: true,
    sections: ['what', 'customers', 'small', 'blocked', 'risks'],
    steps: ['Decide what to offer, and a price', 'Find the first customer', 'Set aside weekly hours for it'],
  },
  other: {
    label: 'Other', icon: '💡', numbers: spend, payback: true,
    sections: ['what', 'why', 'blocked', 'risks'],
    steps: ['Write down what done looks like', 'Choose the first step'],
  },
};

// Offered on an empty app.
export const STARTERS = [
  { name: 'Astra Retrieval', kind: 'business', stage: 'waiting' },
  { name: 'Apply to traditional jobs', kind: 'job', stage: 'idea' },
  { name: 'Grow my net worth', kind: 'growth', stage: 'idea' },
];

export const CHECKIN_DAYS = 30; // ask for a goal's latest number this often
