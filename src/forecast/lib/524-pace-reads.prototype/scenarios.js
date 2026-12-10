// Prototype for epic #524, throwaway. The walkthroughs, one per sub-issue.
window.SCENARIOS = [
  {
    id: 'offline',
    title: 'Cadence, offline',
    tickets: '#516 #523',
    setup: { cadence: 1 },
    text: 'The team reads pace a day at a time, then moves to weekly while offline.',
    watch:
      'Today the read reaches 14 days, too little for weeks, and the screen says only “read again to reach further back”. After the epic nothing needs reading: the store already holds months.',
    steps: [
      ['Go offline', { type: 'online', value: false }],
      ['Change the cadence to 7 days', { type: 'cadence', value: 7 }],
      ['Come back online', { type: 'online', value: true }],
      ['Read again', { type: 'readAgain' }],
    ],
  },
  {
    id: 'closes',
    title: 'Duplicates and won’t-fix',
    tickets: '#517',
    setup: {},
    text: 'Triage closes a duplicate and a not-planned ticket in the milestone; a week passes.',
    watch: 'Today both count as finished: the latest week’s bar and spent so far go up. After the epic only completed closes count.',
    steps: [
      ['Close a ticket as a duplicate', { type: 'close', reason: 'duplicate' }],
      ['Close a ticket as not planned', { type: 'close', reason: 'not planned' }],
      ['A week passes', { type: 'week' }],
      ['Read again', { type: 'readAgain' }],
    ],
  },
  {
    id: 'picks',
    title: 'What each pick brings',
    tickets: '#518',
    setup: {},
    text: 'The milestone query is MLP (milestone) or ready-for-human (label). A ticket matched only by the label is finished; the label comes off as it closes.',
    watch:
      'Today the summary is one line, and the finish just vanishes. After the epic each pick shows its open and finished counts, and ready-for-human’s “0 finished” shows it never brings a finish.',
    steps: [
      ['Finish a ready-for-human ticket', { type: 'rfh' }],
      ['Read again', { type: 'readAgain' }],
    ],
  },
  {
    id: 'window',
    title: 'Closed epic as comparable work',
    tickets: '#520 #516',
    setup: {},
    text: 'Add closed epic #152 Checkout as comparable work: its last ticket finished 19 Oct.',
    watch:
      'Today the milestone’s read cuts comparable work’s periods (Inputs shows 2 weeks), the step counts every period read untrimmed (0 a week), and the #152 chip, read from today, looks quiet. After the epic all three show the same window and pace.',
    steps: [['Add comparable work: epic #152', { type: 'comparable', value: { kind: 'epic', name: '#152' } }]],
  },
  {
    id: 'fallback',
    title: 'Comparable work finished nothing',
    tickets: '#521',
    setup: {},
    text: 'Add label spike as comparable work: its finished tickets are all from May, outside the periods read.',
    watch: 'Both fall back to the milestone’s own pace. Today the Inputs screen says nothing; after the epic it says so, and why.',
    steps: [['Add comparable work: label spike', { type: 'comparable', value: { kind: 'label', name: 'spike' } }]],
  },
  {
    id: 'typed',
    title: 'Typed counts, new cadence',
    tickets: '#522',
    setup: { paceSource: 'typed' },
    text: 'Pace follows counts typed per week. The team moves to 3-day sprints.',
    watch:
      'Today the weekly counts stay and are read as 3-day counts, doubling the pace. After the epic they are cleared, with a notice saying why; moving back to 7 days doesn’t bring them back.',
    steps: [
      ['Change the cadence to 3 days', { type: 'cadence', value: 3 }],
      ['Change the cadence back to 7 days', { type: 'cadence', value: 7 }],
    ],
  },
  {
    id: 'store',
    title: 'Reopened, moved out, new',
    tickets: '#516',
    setup: {},
    text: 'A finished ticket is reopened and closed again; another is moved out of the milestone; a new ticket is added.',
    watch:
      'Watch the store’s line: Read again upserts what changed by id, and the membership check drops the ticket that left. Set “Membership re-read” to once a day under Calls still open, start over, and the moved ticket lingers until tomorrow.',
    steps: [
      ['Reopen and close again a finished ticket', { type: 'reopen' }],
      ['Move a finished ticket out of the milestone', { type: 'moveOut' }],
      ['Add a new ticket to the milestone', { type: 'newTicket' }],
      ['Read again', { type: 'readAgain' }],
      ['A week passes', { type: 'week' }],
      ['Read again', { type: 'readAgain' }],
    ],
  },
  {
    id: 'cap',
    title: 'Over 1,000 results',
    tickets: '#516',
    setup: {},
    text: 'The query grows past GitHub search’s 1,000-result cap.',
    watch: 'Both mark the read incomplete and say so. After the epic the membership re-read is capped too, so it is marked the same way.',
    steps: [
      ['GitHub caps the results', { type: 'cap', value: true }],
      ['Read again', { type: 'readAgain' }],
      ['GitHub returns every result', { type: 'cap', value: false }],
      ['Read again', { type: 'readAgain' }],
    ],
  },
]
window.FREE = [
  [
    'Cadence',
    [
      [1, 'cadence', 1, '1 day'],
      [3, 'cadence', 3, '3 days'],
      [7, 'cadence', 7, '7 days'],
      [14, 'cadence', 14, '14 days'],
    ],
  ],
]
