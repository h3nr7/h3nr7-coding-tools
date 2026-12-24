import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ReportsPage } from './ReportsPage';
import { reports } from './reports';

// The text of one column, top to bottom, for the rows on show.
const column = (name: string) => {
  const headings = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
  const rows = screen.getAllByRole('row').slice(1);
  return rows.map((row) => within(row).getAllByRole('cell')[headings.indexOf(name)]?.textContent);
};

describe('ReportsPage', () => {
  it('has a header of two rows: the title, then the filters', () => {
    render(<ReportsPage reports={reports} />);

    const rows = Array.from(screen.getByRole('banner').children) as HTMLElement[];

    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole('heading', { name: 'Reports' })).toBeInTheDocument();
    expect(within(rows[1]!).getByLabelText('Status')).toBeInTheDocument();
  });

  it('lists the newest report first', () => {
    render(<ReportsPage reports={reports} />);

    expect(column('Report').slice(0, 3)).toEqual(['Quarterly summary', 'Uptime', 'Onboarding funnel']);
  });

  it('shows ten reports a page', async () => {
    const user = userEvent.setup();
    render(<ReportsPage reports={reports} />);

    const first = column('Report');
    expect(first).toHaveLength(10);

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    const second = column('Report');
    expect(second).toHaveLength(10);
    expect(second.filter((title) => first.includes(title))).toEqual([]);
  });

  it('shows only the reports with the chosen status', async () => {
    const user = userEvent.setup();
    render(<ReportsPage reports={reports} />);

    await user.selectOptions(screen.getByLabelText('Status'), 'Archived');

    expect(column('Status')).toEqual(['Archived', 'Archived', 'Archived']);
  });

  it('turns the order around when the Updated heading is clicked', async () => {
    const user = userEvent.setup();
    render(<ReportsPage reports={reports.slice(0, 5)} />);
    const before = column('Report');

    await user.click(screen.getByRole('button', { name: 'Updated' }));

    expect(column('Report')).toEqual(before.reverse());
  });

  it('shows when each report was updated, in UTC', () => {
    const report = { ...reports[0]!, updatedAt: '2026-10-31T23:45:00Z' };
    render(<ReportsPage reports={[report]} />);

    expect(column('Updated')).toEqual(['31 Oct 2026, 23:45 UTC']);
  });
});
