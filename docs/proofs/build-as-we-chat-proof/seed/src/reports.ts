export type Status = 'Published' | 'Draft' | 'Archived';

export const STATUSES: Status[] = ['Published', 'Draft', 'Archived'];

export interface Report {
  id: string;
  title: string;
  owner: string;
  status: Status;
  /** When it was last changed, as an ISO 8601 time in UTC. */
  updatedAt: string;
}

export const reports: Report[] = [
  { id: 'r-01', title: 'Monthly revenue', owner: 'Amara Osei', status: 'Published', updatedAt: '2026-11-02T09:15:00Z' },
  { id: 'r-02', title: 'Churn by plan', owner: 'Ben Hollis', status: 'Published', updatedAt: '2026-10-19T14:40:00Z' },
  { id: 'r-03', title: 'Trial conversions', owner: 'Chiara Conti', status: 'Draft', updatedAt: '2026-11-27T16:05:00Z' },
  { id: 'r-04', title: 'Support backlog', owner: 'Dev Patel', status: 'Published', updatedAt: '2026-12-01T08:30:00Z' },
  { id: 'r-05', title: 'Refunds', owner: 'Amara Osei', status: 'Archived', updatedAt: '2026-03-12T11:00:00Z' },
  { id: 'r-06', title: 'Signups by country', owner: 'Elin Berg', status: 'Published', updatedAt: '2026-09-30T23:45:00Z' },
  { id: 'r-07', title: 'Onboarding funnel', owner: 'Chiara Conti', status: 'Draft', updatedAt: '2026-12-08T10:20:00Z' },
  { id: 'r-08', title: 'Server costs', owner: 'Farid Nasser', status: 'Published', updatedAt: '2026-11-15T07:55:00Z' },
  { id: 'r-09', title: 'Invoice ageing', owner: 'Ben Hollis', status: 'Published', updatedAt: '2026-08-21T13:10:00Z' },
  { id: 'r-10', title: 'Feature adoption', owner: 'Elin Berg', status: 'Draft', updatedAt: '2026-10-05T15:35:00Z' },
  { id: 'r-11', title: 'Team headcount', owner: 'Grace Lin', status: 'Published', updatedAt: '2026-07-14T09:00:00Z' },
  { id: 'r-12', title: 'Uptime', owner: 'Farid Nasser', status: 'Published', updatedAt: '2026-12-11T06:25:00Z' },
  { id: 'r-13', title: 'Email open rates', owner: 'Dev Patel', status: 'Draft', updatedAt: '2026-09-09T12:50:00Z' },
  { id: 'r-14', title: 'Partner payouts', owner: 'Amara Osei', status: 'Published', updatedAt: '2026-06-28T17:30:00Z' },
  { id: 'r-15', title: 'Survey results', owner: 'Grace Lin', status: 'Archived', updatedAt: '2026-01-23T10:45:00Z' },
  { id: 'r-16', title: 'Search terms', owner: 'Elin Berg', status: 'Draft', updatedAt: '2026-11-06T18:15:00Z' },
  { id: 'r-17', title: 'Page load times', owner: 'Farid Nasser', status: 'Published', updatedAt: '2026-10-28T05:40:00Z' },
  { id: 'r-18', title: 'Sales pipeline', owner: 'Ben Hollis', status: 'Published', updatedAt: '2026-12-04T19:05:00Z' },
  { id: 'r-19', title: 'Discount usage', owner: 'Chiara Conti', status: 'Draft', updatedAt: '2026-08-03T08:10:00Z' },
  { id: 'r-20', title: 'Failed payments', owner: 'Amara Osei', status: 'Published', updatedAt: '2026-11-21T21:30:00Z' },
  { id: 'r-21', title: 'Mobile sessions', owner: 'Elin Berg', status: 'Draft', updatedAt: '2026-05-17T14:00:00Z' },
  { id: 'r-22', title: 'Office spend', owner: 'Grace Lin', status: 'Archived', updatedAt: '2026-02-08T16:55:00Z' },
  { id: 'r-23', title: 'Ticket reply times', owner: 'Dev Patel', status: 'Published', updatedAt: '2026-09-18T11:25:00Z' },
  { id: 'r-24', title: 'Referral sources', owner: 'Chiara Conti', status: 'Draft', updatedAt: '2026-10-12T20:20:00Z' },
  { id: 'r-25', title: 'Quarterly summary', owner: 'Grace Lin', status: 'Draft', updatedAt: '2026-12-14T13:45:00Z' },
];
