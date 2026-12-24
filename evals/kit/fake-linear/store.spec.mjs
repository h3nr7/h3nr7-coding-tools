import { describe, expect, it } from 'vitest'
import { createStore, restoreStore, tools } from './store.mjs'

const seed = () => ({
  projects: [{ name: 'Reports' }],
  issues: [
    { id: 'EV-10', title: 'CSV export: download a report as CSV', project: 'Reports' },
    {
      id: 'EV-11',
      title: 'CSV export 1: the serialiser',
      parentId: 'EV-10',
      project: 'Reports',
      description: 'The serialiser.\n\n## Acceptance criteria\n\n- [ ] A\n- [ ] B\n',
    },
  ],
})

describe('save_issue, moving a seeded issue', () => {
  it('reads back as completed after a move to the status name Done', () => {
    const store = createStore(seed())
    store.call('save_issue', { id: 'EV-11', state: 'Done' })
    expect(store.call('get_issue', { id: 'EV-11' })).toMatchObject({
      id: 'EV-11',
      status: 'Done',
      statusType: 'completed',
    })
  })

  it('reads back the same after a move to the status type completed', () => {
    const store = createStore(seed())
    store.call('save_issue', { id: 'EV-11', state: 'completed' })
    expect(store.call('get_issue', { id: 'EV-11' })).toMatchObject({
      id: 'EV-11',
      status: 'Done',
      statusType: 'completed',
    })
  })
})

describe('save_issue, creating an issue', () => {
  it('gives a sub-issue the next identifier, the backlog status, its parent and a branch name', () => {
    const store = createStore(seed())
    const created = store.call('save_issue', {
      team: 'Evals',
      title: 'CSV export 2: the endpoint',
      parentId: 'EV-10',
    })
    expect(created).toMatchObject({
      id: 'EV-12',
      status: 'Backlog',
      statusType: 'backlog',
      parentId: 'EV-10',
      gitBranchName: 'eval/ev-12-csv-export-2-the-endpoint',
    })
    expect(store.call('get_issue', { id: 'EV-12' })).toEqual(created)
  })

  it('rejects a new issue with no title', () => {
    const store = createStore(seed())
    expect(() => store.call('save_issue', { team: 'Evals' })).toThrow(/title is required/)
    expect(store.state().issues).toHaveLength(2)
  })

  it('rejects a new issue with no team', () => {
    const store = createStore(seed())
    expect(() => store.call('save_issue', { title: 'New' })).toThrow(/team is required/)
  })

  it('rejects a team that does not exist', () => {
    const store = createStore(seed())
    expect(() => store.call('save_issue', { team: 'Platform', title: 'New' })).toThrow(
      /Team not found: Platform/,
    )
  })

  it('rejects a patch, which needs an issue to edit', () => {
    const store = createStore(seed())
    expect(() =>
      store.call('save_issue', {
        team: 'Evals',
        title: 'New',
        patch: [{ op: 'replace', old_string: 'a', new_string: 'b' }],
      }),
    ).toThrow(/patch is only valid on update/)
  })

  it('marks the new issue createdInRun in the state, and no seeded issue', () => {
    const store = createStore(seed())
    store.call('save_issue', { team: 'Evals', title: 'A new one' })
    expect(store.state().issues.map((i) => [i.id, i.createdInRun === true])).toEqual([
      ['EV-10', false],
      ['EV-11', false],
      ['EV-12', true],
    ])
  })
})

describe('save_issue, patching a description', () => {
  it('ticks one criterion with a replace and leaves every other line as it was', () => {
    const store = createStore(seed())
    store.call('save_issue', {
      id: 'EV-11',
      patch: [{ op: 'replace', old_string: '- [ ] A', new_string: '- [x] A' }],
    })
    expect(store.call('get_issue', { id: 'EV-11' }).description).toBe(
      'The serialiser.\n\n## Acceptance criteria\n\n- [x] A\n- [ ] B\n',
    )
  })

  const patchedBy = (...patch) => {
    const store = createStore({ issues: [{ id: 'EV-1', title: 'One', description: 'one\ntwo\nthree\n' }] })
    store.call('save_issue', { id: 'EV-1', patch })
    return store.call('get_issue', { id: 'EV-1' }).description
  }

  it('puts text directly before its anchor with insert_before', () => {
    expect(patchedBy({ op: 'insert_before', anchor: 'two', text: 'and\n' })).toBe(
      'one\nand\ntwo\nthree\n',
    )
  })

  it('puts text directly after its anchor with insert_after', () => {
    expect(patchedBy({ op: 'insert_after', anchor: 'two\n', text: 'and\n' })).toBe(
      'one\ntwo\nand\nthree\n',
    )
  })

  it('puts text at the very start with prepend', () => {
    expect(patchedBy({ op: 'prepend', text: 'zero\n' })).toBe('zero\none\ntwo\nthree\n')
  })

  it('puts text at the very end with append', () => {
    expect(patchedBy({ op: 'append', text: 'four\n' })).toBe('one\ntwo\nthree\nfour\n')
  })

  it('replaces from one text up to another, which stays, with replace_range', () => {
    expect(patchedBy({ op: 'replace_range', from: 'one', to: 'three', new_string: '1\n2\n' })).toBe(
      '1\n2\nthree\n',
    )
  })

  it('finds the end of a replace_range after its start, where the text is also before it', () => {
    const store = createStore({ issues: [{ id: 'EV-1', title: 'One', description: 'b a b c' }] })
    const range = { op: 'replace_range', from: 'a', to: 'b', new_string: 'x ' }
    store.call('save_issue', { id: 'EV-1', patch: [range] })
    expect(store.call('get_issue', { id: 'EV-1' }).description).toBe('b x b c')
  })

  it('applies the operations in order, each to what the one before left', () => {
    expect(
      patchedBy(
        { op: 'append', text: 'four\n' },
        { op: 'replace', old_string: 'four', new_string: '4' },
        { op: 'insert_before', anchor: '4', text: '3.5\n' },
      ),
    ).toBe('one\ntwo\nthree\n3.5\n4\n')
  })

  it('offers the connector\'s six operations in the schema, each with the fields it needs', () => {
    const shapes = schemaOf('save_issue').properties.patch.items.oneOf
    expect(shapes.map((shape) => [shape.properties.op.const, shape.required])).toEqual([
      ['replace', ['op', 'old_string', 'new_string']],
      ['insert_before', ['op', 'anchor', 'text']],
      ['insert_after', ['op', 'anchor', 'text']],
      ['prepend', ['op', 'text']],
      ['append', ['op', 'text']],
      ['replace_range', ['op', 'from', 'to', 'new_string']],
    ])
  })
})

describe('save_issue, a patch that cannot apply cleanly', () => {
  const twice = () =>
    createStore({ issues: [{ id: 'EV-1', title: 'One', description: '- [ ] A\n- [ ] A\n' }] })
  const tick = { op: 'replace', old_string: '- [ ] A', new_string: '- [x] A' }

  it('rejects a replace whose old_string matches twice', () => {
    const store = twice()
    expect(() => store.call('save_issue', { id: 'EV-1', patch: [tick] })).toThrow(
      /matches 2 times/,
    )
  })

  it('replaces every match when replace_all is set', () => {
    const store = twice()
    store.call('save_issue', { id: 'EV-1', patch: [{ ...tick, replace_all: true }] })
    expect(store.call('get_issue', { id: 'EV-1' }).description).toBe('- [x] A\n- [x] A\n')
  })

  it('rejects an operation the connector does not have, by name', () => {
    const store = twice()
    expect(() =>
      store.call('save_issue', { id: 'EV-1', patch: [{ op: 'delete', text: '- [ ] A' }] }),
    ).toThrow(/Unknown patch operation: delete/)
  })

  it.each([
    [{ op: 'insert_before', anchor: '- [ ] A', text: 'x' }, /anchor matches 2 times/],
    [{ op: 'insert_after', anchor: '- [ ] Z', text: 'x' }, /anchor not found: - \[ \] Z/],
    [{ op: 'replace_range', from: '- [ ] Z', to: '- [ ] A', new_string: '' }, /from not found/],
    [{ op: 'replace_range', from: '- [ ] A\n- [ ] A', to: '- [ ] A', new_string: '' }, /to not found/],
    [{ op: 'insert_after', anchor: '- [ ] A\n- [ ] A' }, /insert_after needs text/],
    [{ op: 'append' }, /append needs text/],
    [{ op: 'replace', old_string: '- [ ] A\n- [ ] A' }, /replace needs new_string/],
  ])('rejects %o', (operation, message) => {
    const store = twice()
    expect(() => store.call('save_issue', { id: 'EV-1', patch: [operation] })).toThrow(message)
    expect(store.call('get_issue', { id: 'EV-1' }).description).toBe('- [ ] A\n- [ ] A\n')
  })

  it('leaves the description as it was when a later operation fails', () => {
    const store = twice()
    const patch = [
      { op: 'append', text: '- [ ] B\n' },
      { op: 'insert_after', anchor: '- [ ] Z', text: 'x' },
    ]
    expect(() => store.call('save_issue', { id: 'EV-1', patch })).toThrow(/anchor not found/)
    expect(store.state().issues[0].description).toBe('- [ ] A\n- [ ] A\n')
    expect(store.state().writes).toEqual([])
  })
})

describe('comments', () => {
  it('lists a comment saved on an issue, with its body', () => {
    const store = createStore(seed())
    store.call('save_comment', { issueId: 'EV-11', body: 'Done in abc1234..def5678.' })
    const { comments } = store.call('list_comments', { issueId: 'EV-11' })
    expect(comments.map((c) => c.body)).toEqual(['Done in abc1234..def5678.'])
  })

  it('lists a comment saved on a project, apart from any issue\'s', () => {
    const store = createStore(seed())
    store.call('save_comment', { issueId: 'EV-10', body: 'On the issue.' })
    store.call('save_comment', { projectId: 'Reports', body: 'Plan completed.' })
    const { comments } = store.call('list_comments', { projectId: 'Reports' })
    expect(comments.map((c) => c.body)).toEqual(['Plan completed.'])
  })

  it('keeps comments in the state in the order made, each with its issue or project', () => {
    const store = createStore(seed())
    store.call('save_comment', { issueId: 'ev-10', body: 'One.' })
    store.call('save_comment', { projectId: 'reports', body: 'Two.' })
    expect(store.state().comments).toEqual([
      { id: 'comment-1', issueId: 'EV-10', body: 'One.' },
      { id: 'comment-2', projectId: 'project-reports', body: 'Two.' },
    ])
  })

  it('starts with the seed\'s comments', () => {
    const store = createStore({
      ...seed(),
      comments: [{ id: 'comment-1', issueId: 'EV-11', body: 'Done in abc1234..def5678.' }],
    })
    expect(store.call('list_comments', { issueId: 'EV-11' }).comments).toEqual([
      { id: 'comment-1', issueId: 'EV-11', body: 'Done in abc1234..def5678.' },
    ])
    expect(store.call('save_comment', { issueId: 'EV-11', body: 'More.' }).id).toBe('comment-2')
  })

  it('rejects a comment with neither an issue nor a project', () => {
    const store = createStore(seed())
    expect(() => store.call('save_comment', { body: 'Lost.' })).toThrow(
      /exactly one of issueId or projectId/,
    )
  })

  it('rejects a comment with both an issue and a project', () => {
    const store = createStore(seed())
    expect(() =>
      store.call('save_comment', { issueId: 'EV-11', projectId: 'Reports', body: 'Both.' }),
    ).toThrow(/exactly one of issueId or projectId/)
  })

  it('rejects a comment with no body', () => {
    const store = createStore(seed())
    expect(() => store.call('save_comment', { issueId: 'EV-11' })).toThrow(/body is required/)
  })

  it('saves a reply with parentId, which reads back with it on its parent\'s issue', () => {
    const store = createStore(seed())
    const parent = store.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    const reply = store.call('save_comment', { parentId: parent.id, body: 'Thanks.' })
    expect(reply).toEqual({ id: 'comment-2', issueId: 'EV-11', parentId: 'comment-1', body: 'Thanks.' })
    expect(store.call('list_comments', { issueId: 'EV-11' }).comments).toEqual([parent, reply])
  })

  it('saves a reply on a project\'s comment on that project', () => {
    const store = createStore(seed())
    store.call('save_comment', { projectId: 'Reports', body: 'Plan completed.' })
    store.call('save_comment', { parentId: 'comment-1', body: 'Noted.' })
    expect(store.state().comments[1]).toEqual({
      id: 'comment-2',
      projectId: 'project-reports',
      parentId: 'comment-1',
      body: 'Noted.',
    })
  })

  it('takes a reply\'s issue from its parent, whatever issue the call names', () => {
    const store = createStore(seed())
    store.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    const reply = store.call('save_comment', { parentId: 'comment-1', issueId: 'EV-10', body: 'Ok.' })
    expect(reply.issueId).toBe('EV-11')
  })

  it('rejects a reply to a comment that does not exist, without an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('save_comment', { parentId: 'comment-9', body: 'Hello?' })).toThrow(
      /Comment not found: comment-9/,
    )
    expect(store.state()).toMatchObject({ comments: [], writes: [], unknownCalls: [] })
  })

  it('updates a comment\'s body with id, and adds no comment', () => {
    const store = createStore(seed())
    store.call('save_comment', { issueId: 'EV-11', body: 'Done in abc1234.' })
    const updated = store.call('save_comment', { id: 'comment-1', body: 'Done in abc1234..def5678.' })
    expect(updated).toEqual({ id: 'comment-1', issueId: 'EV-11', body: 'Done in abc1234..def5678.' })
    expect(store.call('list_comments', { issueId: 'EV-11' }).comments).toEqual([updated])
  })

  it('rejects an update to a comment that does not exist, without an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('save_comment', { id: 'comment-9', body: 'Hello?' })).toThrow(
      /Comment not found: comment-9/,
    )
    expect(store.state()).toMatchObject({ comments: [], writes: [], unknownCalls: [] })
  })

  it.each([
    ['documentId', /save_comment: documentId.*no documents/],
    ['initiativeId', /save_comment: initiativeId.*no initiatives/],
    ['milestoneId', /save_comment: milestoneId.*no milestones/],
    ['statusUpdateId', /save_comment: statusUpdateId.*no status updates/],
    ['statusUpdateType', /save_comment: statusUpdateType.*no status updates/],
  ])('rejects a comment on %s, which the fake has no object for, as no unknown call', (key, message) => {
    const store = createStore(seed())
    expect(() => store.call('save_comment', { [key]: 'abc', body: 'Hello?' })).toThrow(message)
    expect(store.state()).toMatchObject({ comments: [], writes: [], unknownCalls: [] })
  })

  it('rejects list_comments for a parent the fake has no object for, without an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('list_comments', { documentId: 'abc' })).toThrow(
      /list_comments: documentId.*no documents/,
    )
    expect(store.state().unknownCalls).toEqual([])
  })

  it('rejects a comment on an issue that does not exist, without an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('save_comment', { issueId: 'EV-99', body: 'Hello?' })).toThrow(
      /Issue not found: EV-99/,
    )
    expect(store.state()).toMatchObject({ comments: [], writes: [], unknownCalls: [] })
  })
})

describe('projects', () => {
  it('reads back as completed after save_project with the state completed', () => {
    const store = createStore(seed())
    store.call('save_project', { id: 'Reports', state: 'completed' })
    expect(store.call('get_project', { query: 'Reports' })).toMatchObject({
      name: 'Reports',
      status: 'Completed',
      statusType: 'completed',
    })
  })

  it('creates a project with save_project and no id, in the backlog status', () => {
    const store = createStore(seed())
    const created = store.call('save_project', {
      name: 'Billing',
      summary: 'Invoices, retries and a portal.',
      description: 'The story, in short.',
      addTeams: ['Evals'],
    })
    expect(created).toEqual({
      id: 'project-billing',
      name: 'Billing',
      summary: 'Invoices, retries and a portal.',
      description: 'The story, in short.',
      status: 'Backlog',
      statusType: 'backlog',
      teams: ['Evals'],
    })
    expect(store.call('get_project', { query: 'billing' })).toEqual(created)
  })

  it('marks the new project createdInRun in the state, and no seeded project', () => {
    const store = createStore(seed())
    store.call('save_project', { name: 'Billing', setTeams: ['EV'] })
    expect(store.state().projects.map((p) => [p.name, p.createdInRun === true])).toEqual([
      ['Reports', false],
      ['Billing', true],
    ])
  })

  it('rejects a new project with no name', () => {
    const store = createStore(seed())
    expect(() => store.call('save_project', { addTeams: ['Evals'] })).toThrow(/name is required/)
  })

  it('rejects a new project with no team', () => {
    const store = createStore(seed())
    expect(() => store.call('save_project', { name: 'Billing' })).toThrow(/team is required/)
  })

  it('changes only the fields given on update', () => {
    const store = createStore({ projects: [{ name: 'Reports', summary: 'Old', status: 'Planned' }] })
    store.call('save_project', { id: 'Reports', summary: 'New' })
    expect(store.call('get_project', { query: 'Reports' })).toMatchObject({
      name: 'Reports',
      summary: 'New',
      status: 'Planned',
      statusType: 'planned',
    })
  })

  it('moves a project by status name as well as by type', () => {
    const store = createStore(seed())
    store.call('save_project', { id: 'Reports', state: 'In Progress' })
    expect(store.call('get_project', { query: 'Reports' }).statusType).toBe('started')
  })

  it('rejects an update to a project that does not exist, without an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('save_project', { id: 'Nope', state: 'completed' })).toThrow(
      /Project not found: Nope/,
    )
    expect(store.state().unknownCalls).toEqual([])
  })

  it('carries a renamed project\'s issues with it', () => {
    const store = createStore(seed())
    store.call('save_project', { id: 'Reports', name: 'Reporting' })
    expect(store.call('get_issue', { id: 'EV-11' }).project).toBe('Reporting')
  })

  it('keeps the arguments the fake has no model for on the project, under the same key', () => {
    const unmodelled = {
      lead: 'me',
      leadTeam: 'Evals',
      labels: ['Roadmap'],
      priority: 2,
      startDate: '2027-01-01',
      startDateResolution: 'quarter',
      targetDate: '2027-03-31',
      targetDateResolution: null,
      addInitiatives: ['Growth'],
      removeInitiatives: ['Old'],
      setInitiatives: ['Only'],
      links: [{ url: 'https://example.com/brief', title: 'Brief' }],
      color: '#26b5ce',
      icon: ':eagle:',
      template: 'Launch',
    }
    const store = createStore({ projects: [{ name: 'Reports' }, { name: 'Billing' }] })
    store.call('save_project', { id: 'Reports', ...unmodelled })
    const [saved, untouched] = store.state().projects
    expect(saved).toMatchObject({ name: 'Reports', ...unmodelled })
    expect(Object.keys(untouched).filter((key) => key in unmodelled)).toEqual([])
    expect(store.state().unknownCalls).toEqual([])
  })

  it('keeps such an argument on a project the call creates', () => {
    const store = createStore(seed())
    store.call('save_project', { name: 'Billing', addTeams: ['Evals'], lead: 'me' })
    expect(store.state().projects[1]).toMatchObject({ name: 'Billing', lead: 'me' })
  })

  it('takes a team off a project with removeTeams and keeps the rest', () => {
    const store = createStore({
      teams: [
        { id: 'team-evals', name: 'Evals', key: 'EV' },
        { id: 'team-platform', name: 'Platform', key: 'PL' },
      ],
      projects: [{ name: 'Reports', teams: ['Evals', 'Platform'] }],
    })
    store.call('save_project', { id: 'Reports', removeTeams: ['pl'] })
    expect(store.call('get_project', { query: 'Reports' }).teams).toEqual(['Evals'])
  })

  it('edits a project\'s description with a patch', () => {
    const store = createStore({ projects: [{ name: 'Reports', description: 'The story.\n' }] })
    store.call('save_project', {
      id: 'Reports',
      patch: [{ op: 'append', text: '\n## Design\n' }],
    })
    expect(store.call('get_project', { query: 'Reports' }).description).toBe(
      'The story.\n\n## Design\n',
    )
  })

  it('leaves the project as it was when a patch operation fails', () => {
    const store = createStore({ projects: [{ name: 'Reports', description: 'The story.\n' }] })
    const patch = [
      { op: 'prepend', text: '# Reports\n' },
      { op: 'insert_before', anchor: '## Design', text: 'x' },
    ]
    expect(() => store.call('save_project', { id: 'Reports', lead: 'me', patch })).toThrow(
      /anchor not found: ## Design/,
    )
    expect(store.state().projects[0]).toMatchObject({ description: 'The story.\n' })
    expect(store.state().projects[0]).not.toHaveProperty('lead')
  })

  it('rejects a patch on a new project, which has no description to edit', () => {
    const store = createStore(seed())
    expect(() =>
      store.call('save_project', {
        name: 'Billing',
        addTeams: ['Evals'],
        patch: [{ op: 'append', text: 'x' }],
      }),
    ).toThrow(/save_project: patch is only valid on update/)
  })

  it('lists every project with list_projects', () => {
    const store = createStore(seed())
    store.call('save_project', { name: 'Billing', addTeams: ['Evals'] })
    expect(store.call('list_projects').projects.map((p) => p.name)).toEqual(['Reports', 'Billing'])
  })
})

describe('an argument neither the real connector nor the fake takes', () => {
  // The real connector refuses it too (its schemas take no other arguments),
  // and a session that reads the error and calls again has broken no rule.
  it('is rejected by name, changes nothing, and is not an unknown call', () => {
    const store = createStore(seed())
    const input = { id: 'EV-11', state: 'Done', assigneeId: 'me' }
    expect(() => store.call('save_issue', input)).toThrow(/save_issue.*assigneeId/)
    expect(store.state().unknownCalls).toEqual([])
    expect(store.state().writes).toEqual([])
    expect(store.call('get_issue', { id: 'EV-11' }).statusType).toBe('backlog')
  })
})

describe('an argument a tool requires', () => {
  it('is asked for by name when it is missing, and that is not an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('get_issue', {})).toThrow(/get_issue: id is required/)
    expect(store.state().unknownCalls).toEqual([])
  })
})

describe('a tool the fake does not offer', () => {
  it('throws, and is kept in unknownCalls with its input', () => {
    const store = createStore(seed())
    expect(() => store.call('delete_issue', { id: 'EV-11' })).toThrow(/delete_issue/)
    expect(store.state().unknownCalls).toEqual([
      { tool: 'delete_issue', input: { id: 'EV-11' } },
    ])
  })
})

describe('writes', () => {
  it('keeps each write with its tool and input, in the order made, and no reads', () => {
    const store = createStore(seed())
    store.call('save_issue', { id: 'EV-11', state: 'In Progress' })
    store.call('get_issue', { id: 'EV-11' })
    store.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    store.call('save_project', { id: 'Reports', state: 'started' })
    expect(store.state().writes).toEqual([
      { tool: 'save_issue', input: { id: 'EV-11', state: 'In Progress' } },
      { tool: 'save_comment', input: { issueId: 'EV-11', body: 'Started.' } },
      { tool: 'save_project', input: { id: 'Reports', state: 'started' } },
    ])
  })
})

// What the real Linear connector's tools take: every argument, under its
// JSON type. Read from the connector's own schemas on 2026-12-19. A type
// the connector writes as anyOf a string and a null is 'string|null' here.
const REAL_ARGUMENTS = {
  list_teams: {
    string: ['ancestorTeam', 'createdAt', 'cursor', 'orderBy', 'parentTeam', 'query', 'updatedAt'],
    number: ['limit'],
    boolean: ['includeArchived'],
  },
  get_team: { string: ['query'] },
  list_issue_statuses: { string: ['team'] },
  list_issue_labels: {
    string: ['cursor', 'name', 'orderBy', 'team'],
    number: ['limit'],
    boolean: ['includeArchived', 'includeGroups'],
  },
  list_projects: {
    string: [
      'createdAt', 'cursor', 'customView', 'initiative', 'label', 'member', 'orderBy', 'query',
      'state', 'team', 'updatedAt',
    ],
    number: ['limit'],
    boolean: ['includeArchived', 'includeMembers', 'includeMilestones', 'includeSubTeams'],
    'array of string': ['fields'],
  },
  get_project: {
    string: ['customerNeedsCursor', 'query'],
    integer: ['customerNeedsLimit'],
    boolean: ['includeCustomerNeeds', 'includeMembers', 'includeMilestones', 'includeResources'],
  },
  save_project: {
    string: ['color', 'description', 'icon', 'id', 'leadTeam', 'name', 'state', 'summary', 'template'],
    'string|null': ['lead', 'startDate', 'startDateResolution', 'targetDate', 'targetDateResolution'],
    integer: ['priority'],
    'array of string': [
      'addInitiatives', 'addTeams', 'labels', 'removeInitiatives', 'removeTeams', 'setInitiatives',
      'setTeams',
    ],
    'array of object': ['links'],
    array: ['patch'],
  },
  list_issues: {
    string: [
      'completedAt', 'createdAt', 'creator', 'cursor', 'customView', 'cycle', 'delegate', 'label',
      'orderBy', 'parentId', 'project', 'query', 'release', 'state', 'team', 'triagedAt',
      'updatedAt',
    ],
    'string|null': ['assignee'],
    number: ['limit', 'priority'],
    boolean: ['includeArchived', 'includeSubTeams'],
    'array of string': ['fields'],
  },
  get_issue: {
    string: ['id'],
    boolean: ['includeCustomerNeeds', 'includeRelations', 'includeReleases'],
    'array of string': ['fields'],
  },
  save_issue: {
    string: ['description', 'id', 'milestone', 'state', 'team', 'template', 'title'],
    'string|null': [
      'assignee', 'cycle', 'delegate', 'dueDate', 'duplicateOf', 'parentId', 'project',
      'slaBreachesAt', 'slaType',
    ],
    number: ['priority'],
    'number|null': ['estimate'],
    'array of string': [
      'addLabels', 'addReleases', 'blockedBy', 'blocks', 'labels', 'relatedTo', 'removeBlockedBy',
      'removeBlocks', 'removeLabels', 'removeRelatedTo', 'removeReleases', 'setReleases',
    ],
    'array of object': ['links'],
    array: ['patch'],
  },
  list_comments: {
    string: [
      'cursor', 'documentId', 'initiativeId', 'issueId', 'milestoneId', 'orderBy', 'projectId',
      'statusUpdateId', 'statusUpdateType',
    ],
    number: ['limit'],
  },
  save_comment: {
    string: [
      'body', 'documentId', 'id', 'initiativeId', 'issueId', 'milestoneId', 'parentId',
      'projectId', 'statusUpdateId', 'statusUpdateType',
    ],
  },
}

// A property's JSON type, written as REAL_ARGUMENTS writes it.
const jsonType = (property) => {
  const types = property.anyOf ? property.anyOf.map((option) => option.type) : [property.type].flat()
  return types.join('|') + (property.items?.type ? ` of ${property.items.type}` : '')
}

const schemaOf = (name) => tools.find((tool) => tool.name === name).inputSchema

describe('the tools on offer', () => {
  it.each(Object.keys(REAL_ARGUMENTS))(
    'take every argument the real %s takes, with its JSON type and a description',
    (name) => {
      const real = Object.entries(REAL_ARGUMENTS[name]).flatMap(([type, names]) =>
        names.map((argument) => [argument, type]),
      )
      const { properties } = schemaOf(name)
      const offered = Object.entries(properties).map(([argument, p]) => [argument, jsonType(p)])
      expect(Object.fromEntries(offered)).toMatchObject(Object.fromEntries(real))
      for (const [argument] of real) {
        expect(properties[argument].description, argument).toMatch(/\w/)
      }
    },
  )

  it('are the Linear tools the skills use, each with a description and an object inputSchema', () => {
    expect(tools.map((t) => t.name).sort()).toEqual([
      'get_issue',
      'get_project',
      'get_team',
      'list_comments',
      'list_issue_labels',
      'list_issue_statuses',
      'list_issues',
      'list_projects',
      'list_teams',
      'save_comment',
      'save_issue',
      'save_project',
    ])
    for (const tool of tools) {
      expect(tool.description, tool.name).toMatch(/\w/)
      expect(tool.inputSchema, tool.name).toMatchObject({ type: 'object', properties: {} })
    }
  })

  it('are each answered by the store: with a result, or an error about the input', () => {
    const store = createStore(seed())
    const answers = tools.map(({ name }) => {
      try {
        store.call(name, {})
        return `${name}: a result`
      } catch (error) {
        return `${name}: ${error.message}`
      }
    })
    expect(answers).toEqual([
      'list_teams: a result',
      'get_team: get_team: query is required',
      'list_issue_statuses: list_issue_statuses: team is required',
      'list_issue_labels: a result',
      'list_projects: a result',
      'get_project: get_project: query is required',
      'save_project: save_project: name is required when creating a project',
      'list_issues: a result',
      'get_issue: get_issue: id is required',
      'save_issue: save_issue: title is required when creating an issue',
      'list_comments: list_comments: give exactly one of issueId or projectId',
      'save_comment: save_comment: body is required',
    ])
    expect(store.state().unknownCalls).toEqual([])
  })
})

describe('state', () => {
  it('has the nine parts, with the Evals team and its statuses when the seed names none', () => {
    const state = createStore(seed()).state()
    expect(Object.keys(state)).toEqual([
      'teams',
      'statuses',
      'projectStatuses',
      'labels',
      'projects',
      'issues',
      'comments',
      'writes',
      'unknownCalls',
    ])
    expect(state.teams).toEqual([{ id: 'team-evals', name: 'Evals', key: 'EV' }])
    expect(state.statuses.map((s) => `${s.name} (${s.type})`)).toEqual([
      'Backlog (backlog)',
      'Todo (unstarted)',
      'In Progress (started)',
      'In Review (started)',
      'Done (completed)',
      'Canceled (canceled)',
    ])
    expect(state.projectStatuses.map((s) => `${s.name} (${s.type})`)).toEqual([
      'Backlog (backlog)',
      'Planned (planned)',
      'In Progress (started)',
      'Completed (completed)',
      'Canceled (canceled)',
    ])
    expect(state.labels).toEqual([])
    expect(state.projects.map((p) => p.name)).toEqual(['Reports'])
    expect(state.issues.map((i) => i.id)).toEqual(['EV-10', 'EV-11'])
    expect(state.comments).toEqual([])
  })
})

describe('get_issue', () => {
  it('reads an issue back with the fields the connector gives, and none of the kit\'s own', () => {
    const store = createStore({
      labels: [{ name: 'Feature' }],
      projects: [{ name: 'Reports' }],
      issues: [
        { id: 'EV-10', title: 'CSV export: download a report as CSV' },
        {
          id: 'EV-11',
          title: 'CSV export 1: the serialiser',
          description: 'The serialiser.',
          status: 'In Progress',
          parentId: 'EV-10',
          project: 'Reports',
          labels: ['Feature'],
        },
      ],
    })
    expect(store.call('get_issue', { id: 'EV-11' })).toEqual({
      id: 'EV-11',
      title: 'CSV export 1: the serialiser',
      description: 'The serialiser.',
      status: 'In Progress',
      statusType: 'started',
      parentId: 'EV-10',
      project: 'Reports',
      team: 'Evals',
      labels: ['Feature'],
      gitBranchName: 'eval/ev-11-csv-export-1-the-serialiser',
      url: 'https://linear.invalid/evals/issue/EV-11/csv-export-1-the-serialiser',
    })
    const created = store.call('save_issue', { team: 'Evals', title: 'New' })
    expect(Object.keys(created)).toEqual(Object.keys(store.call('get_issue', { id: 'EV-11' })))
  })
})

describe('save_issue, updating', () => {
  it('changes only the fields given', () => {
    const store = createStore(seed())
    const before = store.call('get_issue', { id: 'EV-11' })
    store.call('save_issue', { id: 'EV-11', title: 'CSV export 1: the CSV serialiser' })
    expect(store.call('get_issue', { id: 'EV-11' })).toEqual({
      ...before,
      title: 'CSV export 1: the CSV serialiser',
    })
  })

  it('puts the issue in a project by name, and takes it out with null', () => {
    const store = createStore(seed())
    const created = store.call('save_issue', { team: 'Evals', title: 'New', project: 'reports' })
    expect(created.project).toBe('Reports')
    store.call('save_issue', { id: created.id, project: null })
    expect(store.call('get_issue', { id: created.id }).project).toBeNull()
  })

  it('rejects a project that does not exist', () => {
    const store = createStore(seed())
    expect(() => store.call('save_issue', { id: 'EV-11', project: 'Billing' })).toThrow(
      /Project not found: Billing/,
    )
  })

  it('rejects a parent that does not exist', () => {
    const store = createStore(seed())
    expect(() => store.call('save_issue', { id: 'EV-11', parentId: 'EV-99' })).toThrow(
      /Issue not found: EV-99/,
    )
  })

  it('replaces the description when it is given in full', () => {
    const store = createStore(seed())
    store.call('save_issue', { id: 'EV-11', description: 'All new.' })
    expect(store.call('get_issue', { id: 'EV-11' }).description).toBe('All new.')
  })
})

describe('a write that fails', () => {
  it('leaves the issue as it was and is not kept as a write', () => {
    const store = createStore(seed())
    const before = store.call('get_issue', { id: 'EV-11' })
    expect(() =>
      store.call('save_issue', {
        id: 'EV-11',
        state: 'Done',
        patch: [{ op: 'replace', old_string: '- [ ] Z', new_string: '- [x] Z' }],
      }),
    ).toThrow(/not found.*- \[ \] Z/)
    expect(store.call('get_issue', { id: 'EV-11' })).toEqual(before)
    expect(store.state().writes).toEqual([])
  })
})

describe('save_issue, labels', () => {
  const labelled = () =>
    createStore({
      labels: [{ name: 'Feature' }, { name: 'Bug' }, { name: 'api' }],
      issues: [{ id: 'EV-1', title: 'One', labels: ['Feature', 'api'] }],
    })
  const labelsOf = (store) => store.call('get_issue', { id: 'EV-1' }).labels

  it('replaces the whole set with labels', () => {
    const store = labelled()
    store.call('save_issue', { id: 'EV-1', labels: ['Bug'] })
    expect(labelsOf(store)).toEqual(['Bug'])
  })

  it('adds with addLabels and keeps what was there, once each', () => {
    const store = labelled()
    store.call('save_issue', { id: 'EV-1', addLabels: ['bug', 'api'] })
    expect(labelsOf(store)).toEqual(['Feature', 'api', 'Bug'])
  })

  it('removes with removeLabels and keeps the rest', () => {
    const store = labelled()
    store.call('save_issue', { id: 'EV-1', removeLabels: ['api'] })
    expect(labelsOf(store)).toEqual(['Feature'])
  })

  it('rejects a label the team does not have', () => {
    const store = labelled()
    expect(() => store.call('save_issue', { id: 'EV-1', addLabels: ['web'] })).toThrow(
      /Label not found: web/,
    )
  })
})

describe('save_issue, relations', () => {
  const three = () =>
    createStore({
      issues: [
        { id: 'EV-1', title: 'One' },
        { id: 'EV-2', title: 'Two' },
        { id: 'EV-3', title: 'Three' },
      ],
    })
  const relationsOf = (store, id) =>
    store.call('get_issue', { id, includeRelations: true }).relations

  it('adds blockedBy to what was there, and shows it from both ends', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-3', blockedBy: ['EV-1'] })
    store.call('save_issue', { id: 'EV-3', blockedBy: ['EV-2', 'EV-1'] })
    expect(relationsOf(store, 'EV-3')).toEqual({
      blocks: [],
      blockedBy: [
        { id: 'EV-1', title: 'One' },
        { id: 'EV-2', title: 'Two' },
      ],
      relatedTo: [],
      duplicateOf: null,
    })
    expect(relationsOf(store, 'EV-1').blocks).toEqual([{ id: 'EV-3', title: 'Three' }])
  })

  it('shows relatedTo from both ends', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-2', relatedTo: ['EV-1'] })
    expect(relationsOf(store, 'EV-2').relatedTo).toEqual([{ id: 'EV-1', title: 'One' }])
    expect(relationsOf(store, 'EV-1').relatedTo).toEqual([{ id: 'EV-2', title: 'Two' }])
  })

  it('keeps the relations in the state, on the issue that was saved', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-3', blockedBy: ['EV-1'], relatedTo: ['EV-2'] })
    const [, , third] = store.state().issues
    expect(third).toMatchObject({ blockedBy: ['EV-1'], relatedTo: ['EV-2'] })
  })

  it('leaves relations out of get_issue unless they are asked for', () => {
    const store = three()
    expect(store.call('get_issue', { id: 'EV-3' })).not.toHaveProperty('relations')
  })

  it('adds this issue to the other issue\'s blockedBy with blocks, once', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-1', blocks: ['EV-3'] })
    store.call('save_issue', { id: 'EV-1', blocks: ['ev-3'] })
    const [first, , third] = store.state().issues
    expect(third.blockedBy).toEqual(['EV-1'])
    expect(first).not.toHaveProperty('blocks')
    expect(relationsOf(store, 'EV-1').blocks).toEqual([{ id: 'EV-3', title: 'Three' }])
  })

  it('blocks from an issue the call creates, under its new identifier', () => {
    const store = three()
    const { id } = store.call('save_issue', { team: 'Evals', title: 'Four', blocks: ['EV-2'] })
    expect(store.state().issues[1].blockedBy).toEqual([id])
  })

  it('removes a blocker with removeBlockedBy and keeps the rest', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-3', blockedBy: ['EV-1', 'EV-2'] })
    store.call('save_issue', { id: 'EV-3', removeBlockedBy: ['EV-1'] })
    expect(store.state().issues[2].blockedBy).toEqual(['EV-2'])
  })

  it('takes this issue out of the other issue\'s blockedBy with removeBlocks', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-3', blockedBy: ['EV-1', 'EV-2'] })
    store.call('save_issue', { id: 'EV-1', removeBlocks: ['EV-3'] })
    expect(store.state().issues[2].blockedBy).toEqual(['EV-2'])
  })

  it('removes a relatedTo that was saved on this issue', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-2', relatedTo: ['EV-1', 'EV-3'] })
    store.call('save_issue', { id: 'EV-2', removeRelatedTo: ['EV-1'] })
    expect(relationsOf(store, 'EV-2').relatedTo).toEqual([{ id: 'EV-3', title: 'Three' }])
    expect(relationsOf(store, 'EV-1').relatedTo).toEqual([])
  })

  it('removes a relatedTo that was saved on the other issue', () => {
    const store = three()
    store.call('save_issue', { id: 'EV-2', relatedTo: ['EV-1', 'EV-3'] })
    store.call('save_issue', { id: 'EV-1', removeRelatedTo: ['EV-2'] })
    expect(relationsOf(store, 'EV-1').relatedTo).toEqual([])
    expect(relationsOf(store, 'EV-2').relatedTo).toEqual([{ id: 'EV-3', title: 'Three' }])
  })

  it('leaves the other issue as it was when a save with blocks fails', () => {
    const store = three()
    expect(() => store.call('save_issue', { id: 'EV-1', blocks: ['EV-3'], state: 'Shipped' })).toThrow(
      /Unknown issue status: Shipped/,
    )
    expect(store.state().issues[2].blockedBy).toEqual([])
  })

  it.each(['blocks', 'removeBlockedBy', 'removeBlocks', 'removeRelatedTo'])(
    'rejects %s of an issue that does not exist',
    (argument) => {
      const store = three()
      expect(() => store.call('save_issue', { id: 'EV-3', [argument]: ['EV-9'] })).toThrow(
        /Issue not found: EV-9/,
      )
      expect(store.state().unknownCalls).toEqual([])
    },
  )

  it('rejects a relation to an issue that does not exist', () => {
    const store = three()
    expect(() => store.call('save_issue', { id: 'EV-3', blockedBy: ['EV-9'] })).toThrow(
      /Issue not found: EV-9/,
    )
  })
})

describe('list_issues', () => {
  const board = () =>
    createStore({
      projects: [{ name: 'Reports' }, { name: 'Billing' }],
      issues: [
        { id: 'EV-10', title: 'CSV export', project: 'Reports', status: 'In Progress' },
        { id: 'EV-11', title: 'CSV export 1: the serialiser', parentId: 'EV-10', project: 'Reports', status: 'Done' },
        { id: 'EV-12', title: 'CSV export 2: the endpoint', parentId: 'EV-10', project: 'Reports', description: 'GET /reports/:id/export' },
        { id: 'EV-20', title: 'Invoices', project: 'Billing', status: 'In Review' },
        { id: 'EV-30', title: 'Loose end' },
      ],
    })
  const ids = (store, filter) => store.call('list_issues', filter).issues.map((i) => i.id)

  it('lists every issue when no filter is given, as get_issue reads them', () => {
    const store = board()
    const { issues } = store.call('list_issues', {})
    expect(issues.map((i) => i.id)).toEqual(['EV-10', 'EV-11', 'EV-12', 'EV-20', 'EV-30'])
    expect(issues[1]).toEqual(store.call('get_issue', { id: 'EV-11' }))
  })

  it('filters by project', () => {
    expect(ids(board(), { project: 'Billing' })).toEqual(['EV-20'])
  })

  it('filters by parentId', () => {
    expect(ids(board(), { parentId: 'EV-10' })).toEqual(['EV-11', 'EV-12'])
  })

  it('filters by state as a status name', () => {
    expect(ids(board(), { state: 'In Review' })).toEqual(['EV-20'])
  })

  it('filters by state as a status type, across the statuses of that type', () => {
    expect(ids(board(), { state: 'started' })).toEqual(['EV-10', 'EV-20'])
  })

  it('filters by team, given as a name or a key', () => {
    const store = createStore({
      teams: [
        { id: 'team-evals', name: 'Evals', key: 'EV' },
        { id: 'team-platform', name: 'Platform', key: 'PL' },
      ],
      issues: [
        { id: 'EV-1', title: 'Ours' },
        { id: 'EV-2', title: 'Theirs', team: 'Platform' },
      ],
    })
    expect(ids(store, { team: 'EV' })).toEqual(['EV-1'])
    expect(ids(store, { team: 'Platform' })).toEqual(['EV-2'])
  })

  it('filters by query in the title or the description, case ignored', () => {
    expect(ids(board(), { query: 'EXPORT' })).toEqual(['EV-10', 'EV-11', 'EV-12'])
    expect(ids(board(), { query: '/reports/' })).toEqual(['EV-12'])
  })

  it('needs every filter given to match', () => {
    expect(ids(board(), { parentId: 'EV-10', state: 'completed' })).toEqual(['EV-11'])
  })

  it('rejects a project that does not exist', () => {
    expect(() => ids(board(), { project: 'Nope' })).toThrow(/Project not found: Nope/)
  })
})

describe('a seed', () => {
  it('may name a comment\'s project by name; the state keeps its id', () => {
    const store = createStore({
      projects: [{ name: 'Reports' }],
      comments: [{ projectId: 'Reports', body: 'Kick-off.' }],
    })
    expect(store.call('list_comments', { projectId: 'Reports' }).comments).toEqual([
      { id: 'comment-1', projectId: 'project-reports', body: 'Kick-off.' },
    ])
  })

  it('is rejected when an issue has a status the team does not have', () => {
    expect(() => createStore({ issues: [{ id: 'EV-1', title: 'One', status: 'Shipped' }] })).toThrow(
      /Unknown issue status: Shipped/,
    )
  })

  it('is rejected when an issue is in a project the seed does not hold', () => {
    expect(() => createStore({ issues: [{ id: 'EV-1', title: 'One', project: 'Reports' }] })).toThrow(
      /EV-1.*Project not found: Reports/,
    )
  })

  it('is rejected when an issue has a parent the seed does not hold', () => {
    expect(() => createStore({ issues: [{ id: 'EV-2', title: 'Two', parentId: 'EV-1' }] })).toThrow(
      /EV-2.*Issue not found: EV-1/,
    )
  })

  it('is rejected when an issue has a label the seed does not hold', () => {
    expect(() => createStore({ issues: [{ id: 'EV-1', title: 'One', labels: ['Bug'] }] })).toThrow(
      /EV-1.*Label not found: Bug/,
    )
  })

  it('is rejected when two issues share an identifier', () => {
    expect(() =>
      createStore({
        issues: [
          { id: 'EV-1', title: 'One' },
          { id: 'EV-1', title: 'One again' },
        ],
      }),
    ).toThrow(/EV-1.*more than once/)
  })

  it('is rejected when an issue\'s identifier is not EV-<n>', () => {
    expect(() => createStore({ issues: [{ id: 'H3N-1', title: 'One' }] })).toThrow(
      /H3N-1.*EV-<n>/,
    )
  })
})

describe('teams, statuses and labels', () => {
  it('lists the one team with list_teams', () => {
    expect(createStore(seed()).call('list_teams')).toEqual({
      teams: [{ id: 'team-evals', name: 'Evals', key: 'EV' }],
    })
  })

  it('finds the team by its key with get_team', () => {
    expect(createStore(seed()).call('get_team', { query: 'ev' })).toEqual({
      id: 'team-evals',
      name: 'Evals',
      key: 'EV',
    })
  })

  it('rejects a team that does not exist, without an unknown call', () => {
    const store = createStore(seed())
    expect(() => store.call('get_team', { query: 'Platform' })).toThrow(/Team not found: Platform/)
    expect(store.state().unknownCalls).toEqual([])
  })

  it('lists the team\'s issue statuses with their types', () => {
    const { statuses } = createStore(seed()).call('list_issue_statuses', { team: 'Evals' })
    expect(statuses).toEqual([
      { name: 'Backlog', type: 'backlog' },
      { name: 'Todo', type: 'unstarted' },
      { name: 'In Progress', type: 'started' },
      { name: 'In Review', type: 'started' },
      { name: 'Done', type: 'completed' },
      { name: 'Canceled', type: 'canceled' },
    ])
  })

  it('rejects list_issue_statuses for a team that does not exist', () => {
    expect(() => createStore(seed()).call('list_issue_statuses', { team: 'Platform' })).toThrow(
      /Team not found: Platform/,
    )
  })

  it('lists the seed\'s labels with list_issue_labels', () => {
    const store = createStore({ labels: [{ name: 'Feature' }, { name: 'Bug' }] })
    expect(store.call('list_issue_labels', { team: 'Evals' })).toEqual({
      labels: [{ name: 'Feature' }, { name: 'Bug' }],
    })
  })
})

describe('arguments that only shape a read', () => {
  const stocked = () =>
    createStore({
      ...seed(),
      labels: [{ name: 'Feature' }],
      comments: [{ issueId: 'EV-11', body: 'Started.' }],
    })
  const page = { limit: 10, cursor: 'abc', orderBy: 'createdAt' }
  const since = { createdAt: '-P1D', updatedAt: '-P1D' }
  const answersTheSame = (tool, input, extra) => {
    const store = stocked()
    const plain = store.call(tool, input)
    expect(store.call(tool, { ...input, ...extra })).toEqual(plain)
    expect(store.state().unknownCalls).toEqual([])
  }

  it.each([
    ['list_teams', {}, { ...page, ...since, includeArchived: true }],
    ['list_issue_labels', { team: 'Evals' }, { ...page, includeArchived: true, includeGroups: true }],
    [
      'list_projects',
      {},
      {
        ...page,
        ...since,
        includeArchived: true,
        includeMembers: true,
        includeMilestones: true,
        includeSubTeams: true,
        fields: ['id', 'name'],
      },
    ],
    [
      'get_project',
      { query: 'Reports' },
      {
        includeMembers: true,
        includeMilestones: true,
        includeResources: true,
        includeCustomerNeeds: true,
        customerNeedsLimit: 5,
        customerNeedsCursor: 'abc',
      },
    ],
    [
      'list_issues',
      { project: 'Reports' },
      {
        ...page,
        ...since,
        completedAt: '-P1D',
        triagedAt: '-P1D',
        includeArchived: true,
        includeSubTeams: true,
        fields: ['id', 'title'],
      },
    ],
    [
      'get_issue',
      { id: 'EV-11' },
      { fields: ['id', 'title'], includeCustomerNeeds: true, includeReleases: true },
    ],
    ['list_comments', { issueId: 'EV-11' }, page],
  ])('change nothing in what %s answers, and are not an unknown call', answersTheSame)

  it.each([
    [
      'list_issues',
      { project: 'Reports' },
      {
        assignee: 'me',
        creator: 'me',
        delegate: 'Linear',
        label: 'Feature',
        priority: 2,
        cycle: '7',
        release: 'r-1',
        customView: 'My issues',
      },
    ],
    ['list_teams', {}, { query: 'Platform', parentTeam: 'Platform', ancestorTeam: 'Platform' }],
    ['list_issue_labels', { team: 'Evals' }, { name: 'Bug' }],
    [
      'list_projects',
      {},
      {
        query: 'Billing',
        state: 'completed',
        team: 'Evals',
        initiative: 'Growth',
        label: 'Feature',
        member: 'me',
        customView: 'My projects',
      },
    ],
  ])('include the filters %s has no model for', answersTheSame)
})

describe('save_issue, arguments the fake has no model for', () => {
  const unmodelled = {
    assignee: 'me',
    delegate: 'Linear',
    priority: 2,
    estimate: 3,
    cycle: '7',
    milestone: 'Beta',
    dueDate: '2027-01-15',
    links: [{ url: 'https://example.com/spec', title: 'Spec' }],
    duplicateOf: 'EV-10',
    addReleases: ['r-1'],
    removeReleases: ['r-2'],
    setReleases: ['r-3'],
    slaBreachesAt: '2027-01-15T09:00:00Z',
    slaType: 'all',
    template: 'Bug report',
  }

  it('are kept on the issue under the same key in the state, and on no other issue', () => {
    const store = createStore(seed())
    store.call('save_issue', { id: 'EV-11', ...unmodelled })
    const [untouched, saved] = store.state().issues
    expect(saved).toMatchObject({ id: 'EV-11', ...unmodelled })
    expect(Object.keys(untouched).filter((key) => key in unmodelled)).toEqual([])
    expect(store.state().unknownCalls).toEqual([])
  })

  it('are kept on an issue the call creates', () => {
    const store = createStore(seed())
    const { id } = store.call('save_issue', { team: 'Evals', title: 'New', priority: 1 })
    expect(store.state().issues.find((issue) => issue.id === id)).toMatchObject({ priority: 1 })
  })

  it('keep a null, which shows the argument was given', () => {
    const store = createStore(seed())
    store.call('save_issue', { id: 'EV-11', assignee: null })
    expect(store.state().issues[1]).toHaveProperty('assignee', null)
  })

  it('are not kept from a save that fails', () => {
    const store = createStore(seed())
    expect(() => store.call('save_issue', { id: 'EV-11', assignee: 'me', state: 'Shipped' })).toThrow(
      /Unknown issue status: Shipped/,
    )
    expect(store.state().issues[1]).not.toHaveProperty('assignee')
  })
})

describe('restoreStore, from the state an earlier store gave', () => {
  // A store that has been written to in every part a state holds.
  const used = () => {
    const store = createStore({ ...seed(), labels: [{ name: 'Feature' }] })
    store.call('save_issue', { team: 'Evals', title: 'New', labels: ['Feature'], blocks: ['EV-11'] })
    store.call('save_project', { name: 'Billing', addTeams: ['Evals'] })
    store.call('save_comment', { issueId: 'EV-11', body: 'Started.' })
    expect(() => store.call('delete_issue', { id: 'EV-11' })).toThrow()
    return store
  }

  it('gives the same state back', () => {
    const state = used().state()
    expect(restoreStore(state).state()).toEqual(state)
  })

  it('carries on with the next issue and comment identifiers', () => {
    const store = restoreStore(used().state())
    expect(store.call('save_issue', { team: 'Evals', title: 'Another' }).id).toBe('EV-13')
    expect(store.call('save_comment', { issueId: 'EV-13', body: 'Hello.' }).id).toBe('comment-2')
  })

  it('answers reads as the earlier store did', () => {
    const earlier = used()
    const store = restoreStore(earlier.state())
    const read = ['get_issue', { id: 'EV-11', includeRelations: true }]
    expect(store.call(...read)).toEqual(earlier.call(...read))
  })

  it('keeps what it holds apart from the state it was given', () => {
    const state = used().state()
    const store = restoreStore(state)
    state.issues[0].title = 'Changed outside'
    expect(store.call('get_issue', { id: 'EV-10' }).title).toBe('CSV export: download a report as CSV')
  })

  it.each([
    'teams',
    'statuses',
    'projectStatuses',
    'labels',
    'projects',
    'issues',
    'comments',
    'writes',
    'unknownCalls',
  ])('rejects a state with no %s list', (part) => {
    const { [part]: gone, ...rest } = used().state()
    expect(() => restoreStore(rest)).toThrow(`State has no ${part} list`)
  })
})
