import { useState } from 'react';
import { STATUSES, type Report, type Status } from './reports';

const PAGE_SIZE = 10;

const updatedFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

type Order = 'newest' | 'oldest';

export function ReportsPage({ reports }: { reports: Report[] }) {
  const [status, setStatus] = useState<Status | 'All'>('All');
  const [order, setOrder] = useState<Order>('newest');
  const [page, setPage] = useState(1);

  const matching = reports.filter((report) => status === 'All' || report.status === status);
  const sorted = matching.sort((a, b) =>
    order === 'newest'
      ? b.updatedAt.localeCompare(a.updatedAt)
      : a.updatedAt.localeCompare(b.updatedAt),
  );
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const visible = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <main className="page">
      <header>
        <div className="title">
          <h1>Reports</h1>
        </div>
        <div className="filters">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={status}
            onChange={(event) => setStatus(event.target.value as Status | 'All')}
          >
            <option>All</option>
            {STATUSES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
      </header>

      <table>
        <thead>
          <tr>
            <th>Report</th>
            <th>Owner</th>
            <th>Status</th>
            <th aria-sort={order === 'newest' ? 'descending' : 'ascending'}>
              <button
                type="button"
                onClick={() => setOrder(order === 'newest' ? 'oldest' : 'newest')}
              >
                Updated
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {visible.map((report) => (
            <tr key={report.id}>
              <td>{report.title}</td>
              <td>{report.owner}</td>
              <td>{report.status}</td>
              <td>{updatedFormat.format(new Date(report.updatedAt))} UTC</td>
            </tr>
          ))}
        </tbody>
      </table>

      <nav className="pager" aria-label="Pages">
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span>
          Page {page} of {pageCount}
        </span>
        <button type="button" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </nav>
    </main>
  );
}
