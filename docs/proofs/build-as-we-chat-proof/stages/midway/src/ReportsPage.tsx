import { useState } from 'react';
import { STATUSES, type Report, type Status } from './reports';

const PAGE_SIZE = 10;

const updatedFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

interface View {
  status: Status | 'All';
  order: 'newest' | 'oldest';
  page: number;
}

export function ReportsPage({ reports }: { reports: Report[] }) {
  const [view, setView] = useState<View>({ status: 'All', order: 'oldest', page: 1 });
  const { status, order, page } = view;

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
        <div className="header-row">
          <h1>Reports</h1>
          <div className="filters">
            <label htmlFor="status">Status</label>
            <select
              id="status"
              value={status}
              onChange={(event) =>
                setView({ ...view, status: event.target.value as Status | 'All' })
              }
            >
              <option>All</option>
              {STATUSES.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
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
                onClick={() =>
                  setView({ ...view, order: order === 'newest' ? 'oldest' : 'newest' })
                }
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
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setView({ ...view, page: page - 1 })}
        >
          Previous
        </button>
        <span>
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          disabled={page >= pageCount}
          onClick={() => setView({ ...view, page: page + 1 })}
        >
          Next
        </button>
      </nav>
    </main>
  );
}
