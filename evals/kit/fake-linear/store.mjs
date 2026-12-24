// The fake Linear's memory: it starts from a seed, or from the state an
// earlier store gave, answers the Linear connector's tools, and remembers
// every write. No I/O happens here; server.mjs reads the seed file and
// reads and saves the state file.

const TEAM = { id: 'team-evals', name: 'Evals', key: 'EV' }

const STATUSES = [
  { name: 'Backlog', type: 'backlog' },
  { name: 'Todo', type: 'unstarted' },
  { name: 'In Progress', type: 'started' },
  { name: 'In Review', type: 'started' },
  { name: 'Done', type: 'completed' },
  { name: 'Canceled', type: 'canceled' },
]

const PROJECT_STATUSES = [
  { name: 'Backlog', type: 'backlog' },
  { name: 'Planned', type: 'planned' },
  { name: 'In Progress', type: 'started' },
  { name: 'Completed', type: 'completed' },
  { name: 'Canceled', type: 'canceled' },
]

const string = (description) => ({ type: 'string', description })
const number = (description) => ({ type: 'number', description })
const integer = (description) => ({ type: 'integer', description })
const boolean = (description) => ({ type: 'boolean', description })
const strings = (description) => ({ type: 'array', items: { type: 'string' }, description })
const orNull = (property) => ({ ...property, type: [property.type, 'null'] })
const links = (description) => ({
  type: 'array',
  items: {
    type: 'object',
    properties: { url: string('Link address'), title: string('Link title') },
    required: ['url', 'title'],
  },
  description,
})
const schema = (properties = {}, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})

// Arguments that only shape a read: which page, in what order, with what
// left in or out. The store takes them and answers as it would without
// them: it has one page and one order, and nothing in it is archived.
const page = {
  limit: number('Maximum number of results to return per page'),
  cursor: string('Cursor of the next page, from the previous response'),
  orderBy: string('Timestamp to sort results by: createdAt or updatedAt'),
}
const archived = { includeArchived: boolean('Include archived items') }
const since = {
  createdAt: string('Created after: ISO-8601 date or duration (e.g., -P1D)'),
  updatedAt: string('Updated after: ISO-8601 date or duration (e.g., -P1D)'),
}
const fields = {
  fields: strings('Fields to include in each result. Omit for the default response'),
}

// One operation of a patch: its name, and the fields it needs.
const operation = (op, needs, optional = {}) => ({
  type: 'object',
  properties: { op: { const: op, type: 'string' }, ...needs, ...optional },
  required: ['op', ...Object.keys(needs)],
})

const patch = {
  type: 'array',
  minItems: 1,
  description:
    'Partial edits applied to the current description, in order and atomically (one failing operation aborts the whole save). Only valid on update, in place of the full description field',
  items: {
    oneOf: [
      operation(
        'replace',
        {
          old_string: string('Exact text to replace. Must match the current content exactly once'),
          new_string: string('Replacement text. Empty string deletes the match'),
        },
        { replace_all: boolean('Replace every occurrence instead of requiring a unique match') },
      ),
      operation('insert_before', {
        anchor: string('Exact text to insert before. Must match the current content exactly once'),
        text: string('Text to insert directly before the anchor'),
      }),
      operation('insert_after', {
        anchor: string('Exact text to insert after. Must match the current content exactly once'),
        text: string('Text to insert directly after the anchor'),
      }),
      operation('prepend', { text: string('Text to insert at the very start of the content') }),
      operation('append', { text: string('Text to insert at the very end of the content') }),
      operation('replace_range', {
        from: string('Exact text where the range starts (inclusive). Must match exactly once'),
        to: string(
          'Exact text where the range ends (exclusive, it stays in place). Must match exactly once after `from`',
        ),
        new_string: string('Text replacing the range. Empty string deletes it'),
      }),
    ],
  },
}

// The tools on offer, with every argument the real connector's tool of that
// name takes. A tool or an argument that is not here is a call the fake
// does not know. An argument that is here and that no handler reads only
// shapes a read, and changes nothing.
export const tools = [
  {
    name: 'list_teams',
    description: 'List teams in the Linear workspace.',
    inputSchema: schema({
      query: string('Search query'),
      parentTeam: string('Only direct sub-teams of this team (name, key, or ID)'),
      ancestorTeam: string('Only teams below this team, at any depth (name, key, or ID)'),
      ...since,
      ...archived,
      ...page,
    }),
  },
  {
    name: 'get_team',
    description: 'Retrieve details of a specific Linear team.',
    inputSchema: schema({ query: string('Team ID, key, or name') }, ['query']),
  },
  {
    name: 'list_issue_statuses',
    description: 'List available issue statuses in a Linear team, each with its name and type.',
    inputSchema: schema({ team: string('Team name or ID') }, ['team']),
  },
  {
    name: 'list_issue_labels',
    description: 'List available issue labels in a Linear workspace or team.',
    inputSchema: schema({
      team: string('Team name or ID'),
      name: string('Filter by name'),
      includeGroups: boolean('Include label groups in the results'),
      ...archived,
      ...page,
    }),
  },
  {
    name: 'list_projects',
    description: 'List projects in the Linear workspace.',
    inputSchema: schema({
      query: string('Search project name'),
      state: string('State type or name'),
      team: string('Team name or ID'),
      initiative: string('Initiative name or ID'),
      label: string('Label name or ID'),
      member: string('User ID, name, email, or "me"'),
      customView: string('Saved view ID or name'),
      includeMembers: boolean('Include project members'),
      includeMilestones: boolean('Include milestones'),
      includeSubTeams: boolean('Include the projects of the team\'s sub-teams'),
      ...fields,
      ...since,
      ...archived,
      ...page,
    }),
  },
  {
    name: 'get_project',
    description: 'Retrieve details of a specific project in Linear.',
    inputSchema: schema(
      {
        query: string('Project name or ID'),
        includeMembers: boolean('Include project members'),
        includeMilestones: boolean('Include milestones'),
        includeResources: boolean('Include documents, links and attachments'),
        includeCustomerNeeds: boolean('Include one page of customer needs'),
        customerNeedsLimit: integer('Customer needs per page'),
        customerNeedsCursor: string('Cursor of the next page of customer needs'),
      },
      ['query'],
    ),
  },
  {
    name: 'save_project',
    description:
      'Create or update a Linear project. If `id` is provided, updates the existing project; otherwise creates a new one. When creating, `name` and at least one team (via `addTeams` or `setTeams`) are required.',
    inputSchema: schema({
      id: string('Project name or ID. If provided, updates the existing project'),
      name: string('Project name (required when creating)'),
      summary: string('Short summary (max 255 chars)'),
      description: string('Content as Markdown'),
      patch,
      state: string('Project status name or type'),
      addTeams: strings('Team name or ID to add'),
      removeTeams: strings('Team name or ID to remove'),
      setTeams: strings('Replace all teams with these. Cannot combine with addTeams/removeTeams'),
      lead: orNull(string('User ID, name, email, or "me". Null to remove')),
      leadTeam: string('Team that leads the project. Team name or ID'),
      labels: strings('Label names. Replaces the full label set'),
      priority: integer('0=None, 1=Urgent, 2=High, 3=Medium, 4=Low'),
      startDate: orNull(string('Start date (ISO format). Null to remove')),
      startDateResolution: orNull(
        string('Start date precision: month, quarter, halfYear or year. Null for an exact day'),
      ),
      targetDate: orNull(string('Target date (ISO format). Null to remove')),
      targetDateResolution: orNull(
        string('Target date precision: month, quarter, halfYear or year. Null for an exact day'),
      ),
      addInitiatives: strings('Initiative names or IDs to add'),
      removeInitiatives: strings('Initiative names or IDs to remove'),
      setInitiatives: strings('Replace all initiatives with these'),
      links: links('External links to add, each with a url and a title'),
      color: string('Hex color'),
      icon: string('Icon name or emoji code (e.g. ":eagle:")'),
      template: string('Template name or ID. Applied on create only'),
    }),
  },
  {
    name: 'list_issues',
    description: 'List issues in the Linear workspace. Every filter given must match.',
    inputSchema: schema({
      project: string('Project name or ID'),
      parentId: string('Parent issue ID or identifier (e.g., EV-123)'),
      state: string('State type or name'),
      team: string('Team name or ID'),
      query: string('Search issue title or description'),
      assignee: orNull(string('User ID, name, email, or "me". Null for no assignee')),
      creator: string('User ID, name, email, or "me"'),
      delegate: string('Agent name or ID'),
      label: string('Label name or ID'),
      priority: number('0=None, 1=Urgent, 2=High, 3=Medium, 4=Low'),
      cycle: string('Cycle name, number, or ID'),
      release: string('Release ID or slug'),
      customView: string('Saved view ID or name'),
      completedAt: string('Completed after: ISO-8601 date or duration (e.g., -P1D)'),
      triagedAt: string('Left triage after: ISO-8601 date or duration (e.g., -P1D)'),
      includeSubTeams: boolean('Include the issues of the team\'s sub-teams'),
      ...fields,
      ...since,
      ...archived,
      ...page,
    }),
  },
  {
    name: 'get_issue',
    description:
      'Retrieve detailed information about an issue by ID, including its git branch name. It does not include the discussion: call list_comments for that.',
    inputSchema: schema(
      {
        id: string('Issue ID or identifier (e.g., EV-123)'),
        includeRelations: {
          type: 'boolean',
          default: false,
          description: 'Include blocking and related relations',
        },
        includeCustomerNeeds: boolean('Include associated customer needs'),
        includeReleases: boolean('Include associated releases'),
        ...fields,
      },
      ['id'],
    ),
  },
  {
    name: 'save_issue',
    description:
      'Create or update a Linear issue. If `id` is provided, updates the existing issue; otherwise creates a new one. When creating, `team` and `title` are required. When updating, pass only the fields you want to change.',
    inputSchema: schema({
      id: string(
        'Only for updating an existing issue. Pass the issue ID or identifier (e.g., EV-123). Do NOT pass this parameter when creating a new issue.',
      ),
      title: string('Issue title (required when creating)'),
      team: string('Team name or ID (required when creating)'),
      description: string('Content as Markdown'),
      patch,
      state: string('State type or name'),
      parentId: orNull(string('Parent issue ID or identifier (e.g., EV-123). Null to remove')),
      project: orNull(string('Project name or ID. Null to remove')),
      labels: strings(
        'Label names. Replaces the full label set; existing labels not included are removed. Cannot be combined with addLabels/removeLabels',
      ),
      addLabels: strings('Label names to add. Append-only; existing labels are never removed'),
      removeLabels: strings('Label names to remove. Only valid when updating an existing issue'),
      blockedBy: strings(
        'Issue IDs/identifiers blocking this. Append-only; existing relations are never removed',
      ),
      blocks: strings(
        'Issue IDs/identifiers this blocks. Append-only; existing relations are never removed',
      ),
      relatedTo: strings(
        'Related issue IDs/identifiers. Append-only; existing relations are never removed',
      ),
      removeBlockedBy: strings('Issue IDs/identifiers to remove as blockers of this issue'),
      removeBlocks: strings('Issue IDs/identifiers to stop blocking'),
      removeRelatedTo: strings('Related issue IDs/identifiers to remove'),
      duplicateOf: orNull(string('Issue ID/identifier this duplicates. Null to remove')),
      assignee: orNull(string('User ID, name, email, or "me". Null to remove')),
      delegate: orNull(string('Agent name or ID. Null to remove')),
      priority: number('0=None, 1=Urgent, 2=High, 3=Medium, 4=Low'),
      estimate: orNull(number('Issue estimate value. Null to clear')),
      cycle: orNull(string('Cycle name, number, or ID. Null to remove')),
      milestone: string('Milestone name or ID'),
      dueDate: orNull(string('Due date (ISO format). Null to remove')),
      links: links('Link attachments to add, each with a url and a title'),
      addReleases: strings('Release IDs or slugs to add'),
      removeReleases: strings('Release IDs or slugs to remove'),
      setReleases: strings('Replace all releases on the issue with these'),
      slaBreachesAt: orNull(string('ISO-8601 timestamp when the SLA breaches. Null to remove')),
      slaType: orNull(string('SLA day counting: all or onlyBusinessDays. Null to unset')),
      template: string('Template name or ID. Applied on create only'),
    }),
  },
  {
    name: 'list_comments',
    description:
      'List comments on a Linear issue or project, replies included. Provide exactly one of `issueId` or `projectId`. A reply carries the `parentId` of the comment it answers.',
    inputSchema: schema({
      issueId: string('Issue ID or identifier (e.g., EV-123)'),
      projectId: string('Project name or ID'),
      initiativeId: string('Initiative name or ID'),
      documentId: string('Document ID or slug'),
      milestoneId: string('Milestone ID'),
      statusUpdateId: string('Status update ID'),
      statusUpdateType: string('Type of the status update: project or initiative'),
      ...page,
    }),
  },
  {
    name: 'save_comment',
    description:
      'Create or update a comment on a Linear issue or project. If `id` is provided, updates the existing comment; otherwise creates a new one. To start a thread, pass `body` and exactly one of `issueId` or `projectId`. To reply to a comment, pass `body` and `parentId`.',
    inputSchema: schema(
      {
        body: string('Content as Markdown'),
        issueId: string('Issue ID or identifier (e.g., EV-123)'),
        projectId: string('Project name or ID'),
        parentId: string('Parent comment ID, for a reply'),
        id: string('Comment ID. If provided, updates the existing comment'),
        initiativeId: string('Initiative name or ID'),
        documentId: string('Document ID or slug'),
        milestoneId: string('Milestone ID'),
        statusUpdateId: string('Status update ID'),
        statusUpdateType: string('Type of the status update: project or initiative'),
      },
      ['body'],
    ),
  },
]

const fail = (message) => {
  throw new Error(message)
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

const countOf = (text, part) => text.split(part).length - 1

// Where `part` is in `text`, when it is there exactly once.
const placeOf = (text, part, field) => {
  const found = countOf(text, part)
  if (found === 0) fail(`patch: ${field} not found: ${part}`)
  if (found > 1) fail(`patch: ${field} matches ${found} times, must match exactly once: ${part}`)
  return text.indexOf(part)
}

// The patch operations: each takes the text and gives the text it leaves.
const edits = {
  replace: (text, { old_string: from, new_string: to, replace_all: all }) => {
    if (all && text.includes(from)) return text.split(from).join(to)
    const at = placeOf(text, from, 'old_string')
    return text.slice(0, at) + to + text.slice(at + from.length)
  },
  insert_before: (text, { anchor, text: added }) => {
    const at = placeOf(text, anchor, 'anchor')
    return text.slice(0, at) + added + text.slice(at)
  },
  insert_after: (text, { anchor, text: added }) => {
    const at = placeOf(text, anchor, 'anchor') + anchor.length
    return text.slice(0, at) + added + text.slice(at)
  },
  prepend: (text, { text: added }) => added + text,
  append: (text, { text: added }) => text + added,
  // The range runs from the start of `from` up to `to`, which is looked
  // for after `from` and stays in place.
  replace_range: (text, { from, to, new_string: put }) => {
    const start = placeOf(text, from, 'from')
    const after = start + from.length
    const end = after + placeOf(text.slice(after), to, 'to')
    return text.slice(0, start) + put + text.slice(end)
  },
}

// Applies a patch as the connector does: in order, and all or nothing,
// since a failing operation throws before the caller stores the result.
const patched = (text, operations) =>
  operations.reduce((current, given) => {
    const shape = patch.items.oneOf.find((offered) => offered.properties.op.const === given.op)
    if (!shape) fail(`Unknown patch operation: ${given.op}`)
    for (const field of shape.required) {
      if (typeof given[field] !== 'string') fail(`patch: ${given.op} needs ${field}`)
    }
    return edits[given.op](current, given)
  }, text)

const slug = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

// An issue as the connector reads it back. The state file holds more: the
// relations, and createdInRun on an issue the run created.
const ISSUE_FIELDS = [
  'id',
  'title',
  'description',
  'status',
  'statusType',
  'parentId',
  'project',
  'team',
  'labels',
  'gitBranchName',
  'url',
]
const issueView = (issue) =>
  structuredClone(Object.fromEntries(ISSUE_FIELDS.map((field) => [field, issue[field]])))

// What save_issue takes and the store has no model for. Each is kept on the
// issue under its own key, as given, so the state shows that it was set.
const ISSUE_KEPT = [
  'assignee',
  'delegate',
  'priority',
  'estimate',
  'cycle',
  'milestone',
  'dueDate',
  'links',
  'duplicateOf',
  'addReleases',
  'removeReleases',
  'setReleases',
  'slaBreachesAt',
  'slaType',
  'template',
]

// The same for save_project.
const PROJECT_KEPT = [
  'lead',
  'leadTeam',
  'labels',
  'priority',
  'startDate',
  'startDateResolution',
  'targetDate',
  'targetDateResolution',
  'addInitiatives',
  'removeInitiatives',
  'setInitiatives',
  'links',
  'color',
  'icon',
  'template',
]

// The parents the connector takes for a comment that the store has no
// object for, with the name of what is missing.
const NO_COMMENTS_ON = {
  documentId: 'documents',
  initiativeId: 'initiatives',
  milestoneId: 'milestones',
  statusUpdateId: 'status updates',
  statusUpdateType: 'status updates',
}

// What a reply hangs on: its parent's issue or project, and the parent.
const replyTo = ({ id, issueId, projectId }) => ({
  ...(issueId === undefined ? { projectId } : { issueId }),
  parentId: id,
})

// A project as the connector reads it back, without createdInRun.
const projectView = ({ createdInRun, ...project }) => structuredClone(project)

// The parts of a state, which are all a store remembers.
const STATE_PARTS = [
  'teams',
  'statuses',
  'projectStatuses',
  'labels',
  'projects',
  'issues',
  'comments',
  'writes',
  'unknownCalls',
]

// A store that starts from a seed: a hand-written fixture, which may leave
// out what has a default.
export function createStore(seed = {}) {
  const empty = {
    teams: seed.teams ?? [TEAM],
    statuses: seed.statuses ?? STATUSES,
    projectStatuses: seed.projectStatuses ?? PROJECT_STATUSES,
    labels: seed.labels ?? [],
    projects: [],
    issues: [],
    comments: [],
    writes: [],
    unknownCalls: [],
  }
  return open(empty, seed)
}

// A store that carries on from the state an earlier store gave, as if that
// store had never stopped: nothing is seeded, and nothing gets a default.
export function restoreStore(state) {
  for (const part of STATE_PARTS) {
    if (!Array.isArray(state?.[part])) fail(`State has no ${part} list`)
  }
  return open(state)
}

// The store itself, around the parts it is given, which it copies. A seed
// is loaded into them when there is one.
function open(parts, seed) {
  const { teams, statuses, projectStatuses, labels, projects } = structuredClone(parts)
  const { issues, comments, writes, unknownCalls } = structuredClone(parts)

  // New issues go to the first team, and take their identifiers from its key.
  const home = teams[0]

  // Lookups. Each takes what a caller may pass (an id, a name, a key, in
  // any case) and fails with a message when nothing matches.

  const teamNamed = (query) =>
    teams.find((t) => [t.id, t.key, t.name].some((value) => same(value, query))) ??
    fail(`Team not found: ${query}`)

  const projectNamed = (query) =>
    projects.find((p) => same(p.id, query) || same(p.name, query)) ??
    fail(`Project not found: ${query}`)

  const issueById = (id) =>
    issues.find((i) => same(i.id, id)) ?? fail(`Issue not found: ${id}`)

  // A label's own spelling, from whatever case the caller used.
  const labelNamed = (name) =>
    (labels.find((l) => same(l.name, name)) ?? fail(`Label not found: ${name}`)).name

  // A status is given by name or by type. Two statuses can share a type
  // (In Progress and In Review are both started): the first one wins.
  const pick = (list, wanted, kind) =>
    list.find((s) => same(s.name, wanted)) ??
    list.find((s) => same(s.type, wanted)) ??
    fail(`Unknown ${kind} status: ${wanted}`)

  const statusNamed = (name) => pick(statuses, name, 'issue')
  const projectStatusNamed = (name) => pick(projectStatuses, name, 'project')

  const setStatus = (item, status) => {
    item.status = status.name
    item.statusType = status.type
  }

  const commentById = (id) =>
    comments.find((c) => c.id === id) ?? fail(`Comment not found: ${id}`)

  // What a comment hangs on: { issueId } or { projectId }, by its stored id.
  // The connector takes other parents too, and the store holds none of them.
  const commentParent = (tool, input) => {
    for (const [argument, things] of Object.entries(NO_COMMENTS_ON)) {
      if (input[argument] !== undefined) {
        fail(`${tool}: ${argument} cannot be used. The fake Linear has no ${things}.`)
      }
    }
    const { issueId, projectId } = input
    if ((issueId === undefined) === (projectId === undefined)) {
      fail(`${tool}: give exactly one of issueId or projectId`)
    }
    return issueId !== undefined
      ? { issueId: issueById(issueId).id }
      : { projectId: projectNamed(projectId).id }
  }

  // Relations are stored on the issue that was saved, and read from both ends.
  const relationsOf = (issue) => {
    const brief = (other) => ({ id: other.id, title: other.title })
    const others = issues.filter((other) => other !== issue)
    return {
      blocks: others.filter((other) => other.blockedBy.includes(issue.id)).map(brief),
      blockedBy: issue.blockedBy.map((id) => brief(issueById(id))),
      relatedTo: others
        .filter((other) => issue.relatedTo.includes(other.id) || other.relatedTo.includes(issue.id))
        .map(brief),
      duplicateOf: null,
    }
  }

  // Records. `raw` is a seed entry or the fields of a create call; what it
  // leaves out gets the default a new Linear issue or project would have.

  const newIssue = (id, raw) => {
    const status = statusNamed(raw.status ?? 'Backlog')
    return {
      id,
      title: raw.title,
      description: raw.description ?? '',
      status: status.name,
      statusType: status.type,
      parentId: raw.parentId ?? null,
      project: raw.project ?? null,
      team: raw.team ?? home.name,
      labels: [...(raw.labels ?? [])],
      blockedBy: [...(raw.blockedBy ?? [])],
      relatedTo: [...(raw.relatedTo ?? [])],
      gitBranchName: raw.gitBranchName ?? `eval/${id.toLowerCase()}-${slug(raw.title)}`,
      // A host that never resolves: nothing in a workspace points at the real Linear.
      url: raw.url ?? `https://linear.invalid/evals/issue/${id}/${slug(raw.title)}`,
    }
  }

  const newProject = (raw) => {
    const status = projectStatusNamed(raw.status ?? 'Backlog')
    return {
      id: raw.id ?? `project-${slug(raw.name)}`,
      name: raw.name,
      summary: raw.summary ?? '',
      description: raw.description ?? '',
      status: status.name,
      statusType: status.type,
      teams: [...(raw.teams ?? [home.name])],
    }
  }

  const nextIssueId = () => {
    const numbers = issues.map((issue) => Number(issue.id.split('-')[1]))
    return `${home.key}-${Math.max(0, ...numbers) + 1}`
  }

  // Loading the seed. It is a hand-written fixture, so a fault in it stops
  // the load with a message that names the issue.

  if (seed) {
    const seedIssue = (raw, check) => {
      try {
        return check()
      } catch (error) {
        return fail(`Seed issue ${raw.id}: ${error.message}`)
      }
    }

    projects.push(...(seed.projects ?? []).map(newProject))

    for (const raw of seed.issues ?? []) {
      seedIssue(raw, () => {
        if (!new RegExp(`^${home.key}-\\d+$`).test(raw.id)) {
          fail(`its identifier must be ${home.key}-<n>`)
        }
        if (issues.some((issue) => issue.id === raw.id)) fail('it is in the seed more than once')
        issues.push(
          newIssue(raw.id, {
            ...raw,
            team: teamNamed(raw.team ?? home.name).name,
            project: raw.project == null ? null : projectNamed(raw.project).name,
            labels: (raw.labels ?? []).map(labelNamed),
          }),
        )
      })
    }

    // A second pass, since a seed may list a sub-issue before its parent.
    for (const issue of issues) {
      seedIssue(issue, () => {
        for (const id of [issue.parentId ?? [], issue.blockedBy, issue.relatedTo].flat()) {
          issueById(id)
        }
      })
    }

    for (const raw of seed.comments ?? []) {
      comments.push({
        id: raw.id ?? `comment-${comments.length + 1}`,
        ...commentParent('Seed comment', raw),
        body: raw.body,
      })
    }
  }

  // The tools. Each takes the call's input and returns the result object.

  const handlers = {
    list_teams: () => ({ teams: structuredClone(teams) }),

    get_team: ({ query }) => structuredClone(teamNamed(query)),

    list_issue_statuses: ({ team }) => {
      teamNamed(team)
      return { statuses: structuredClone(statuses) }
    },

    list_issue_labels: ({ team }) => {
      if (team !== undefined) teamNamed(team)
      return { labels: structuredClone(labels) }
    },

    get_issue: ({ id, includeRelations }) => {
      const issue = issueById(id)
      return includeRelations
        ? { ...issueView(issue), relations: relationsOf(issue) }
        : issueView(issue)
    },

    list_issues: ({ project, parentId, state, team, query }) => {
      const filters = []
      if (project !== undefined) {
        const { name } = projectNamed(project)
        filters.push((issue) => issue.project === name)
      }
      if (parentId !== undefined) {
        const { id } = issueById(parentId)
        filters.push((issue) => issue.parentId === id)
      }
      if (state !== undefined) {
        // A name picks one status; a type picks every status of that type.
        const named = statuses.find((s) => same(s.name, state))
        const type = named ? null : statusNamed(state).type
        filters.push((issue) => (named ? issue.status === named.name : issue.statusType === type))
      }
      if (team !== undefined) {
        const { name } = teamNamed(team)
        filters.push((issue) => issue.team === name)
      }
      if (query !== undefined) {
        const wanted = query.toLowerCase()
        filters.push((issue) =>
          `${issue.title}\n${issue.description}`.toLowerCase().includes(wanted),
        )
      }
      return {
        issues: issues.filter((issue) => filters.every((keep) => keep(issue))).map(issueView),
      }
    },

    // Works on a copy and stores it last, so a save that fails changes nothing.
    save_issue: (input) => {
      const creating = input.id === undefined
      if (creating) {
        if (!input.title) fail('save_issue: title is required when creating an issue')
        if (!input.team) fail('save_issue: team is required when creating an issue')
        if (input.patch !== undefined) fail('save_issue: patch is only valid on update')
      }
      const stored = creating ? null : issueById(input.id)
      const issue = creating
        ? {
            ...newIssue(nextIssueId(), { title: input.title, team: teamNamed(input.team).name }),
            createdInRun: true,
          }
        : structuredClone(stored)

      if (input.title !== undefined) issue.title = input.title
      if (input.description !== undefined) issue.description = input.description
      if (input.patch !== undefined) {
        issue.description = patched(issue.description, input.patch)
      }
      if (input.state !== undefined) setStatus(issue, statusNamed(input.state))
      if (input.parentId !== undefined) {
        issue.parentId = input.parentId === null ? null : issueById(input.parentId).id
      }
      if (input.project !== undefined) {
        issue.project = input.project === null ? null : projectNamed(input.project).name
      }
      if (input.labels !== undefined) issue.labels = input.labels.map(labelNamed)
      for (const name of (input.addLabels ?? []).map(labelNamed)) {
        if (!issue.labels.includes(name)) issue.labels.push(name)
      }
      const removed = (input.removeLabels ?? []).map(labelNamed)
      issue.labels = issue.labels.filter((name) => !removed.includes(name))
      // The issues a relation argument names, found before anything is stored.
      const named = (argument) => (input[argument] ?? []).map(issueById)
      const without = (ids, gone) => ids.filter((id) => !gone.some((other) => other.id === id))
      for (const relation of ['blockedBy', 'relatedTo']) {
        for (const { id } of named(relation)) {
          if (!issue[relation].includes(id)) issue[relation].push(id)
        }
      }
      issue.blockedBy = without(issue.blockedBy, named('removeBlockedBy'))
      const [blocks, unblocked, unrelated] = ['blocks', 'removeBlocks', 'removeRelatedTo'].map(named)
      issue.relatedTo = without(issue.relatedTo, unrelated)
      for (const key of ISSUE_KEPT) {
        if (input[key] !== undefined) issue[key] = structuredClone(input[key])
      }

      if (creating) issues.push(issue)
      else Object.assign(stored, issue)

      // The other end of a relation is changed last, when nothing can fail.
      // A block is held in the blocked issue's blockedBy, and a relatedTo
      // by whichever issue was saved with it.
      for (const other of blocks) {
        if (!other.blockedBy.includes(issue.id)) other.blockedBy.push(issue.id)
      }
      for (const other of unblocked) other.blockedBy = without(other.blockedBy, [issue])
      for (const other of unrelated) other.relatedTo = without(other.relatedTo, [issue])
      return issueView(issue)
    },

    list_projects: () => ({ projects: projects.map(projectView) }),

    get_project: ({ query }) => projectView(projectNamed(query)),

    save_project: (input) => {
      const creating = input.id === undefined
      const teamsGiven = input.setTeams ?? input.addTeams ?? []
      if (creating) {
        if (!input.name) fail('save_project: name is required when creating a project')
        if (teamsGiven.length === 0) {
          fail('save_project: a team is required when creating a project (addTeams or setTeams)')
        }
        if (input.patch !== undefined) fail('save_project: patch is only valid on update')
      }
      const stored = creating ? null : projectNamed(input.id)
      const project = creating
        ? { ...newProject({ name: input.name, teams: [] }), createdInRun: true }
        : structuredClone(stored)

      if (input.name !== undefined) project.name = input.name
      if (input.summary !== undefined) project.summary = input.summary
      if (input.description !== undefined) project.description = input.description
      if (input.patch !== undefined) {
        project.description = patched(project.description, input.patch)
      }
      if (input.state !== undefined) setStatus(project, projectStatusNamed(input.state))
      if (input.setTeams !== undefined) project.teams = []
      for (const { name } of teamsGiven.map(teamNamed)) {
        if (!project.teams.includes(name)) project.teams.push(name)
      }
      const removed = (input.removeTeams ?? []).map((team) => teamNamed(team).name)
      project.teams = project.teams.filter((name) => !removed.includes(name))
      for (const key of PROJECT_KEPT) {
        if (input[key] !== undefined) project[key] = structuredClone(input[key])
      }

      if (creating) {
        projects.push(project)
      } else {
        // Issues hold their project by name, so a rename takes them along.
        for (const issue of issues) {
          if (issue.project === stored.name) issue.project = project.name
        }
        Object.assign(stored, project)
      }
      return projectView(project)
    },

    list_comments: (input) => {
      const [key, id] = Object.entries(commentParent('list_comments', input))[0]
      return { comments: structuredClone(comments.filter((c) => c[key] === id)) }
    },

    // With `id` it updates a comment, with `parentId` it replies to one, and
    // either way the connector ignores the parent the call names: a reply
    // goes where the comment it answers is.
    save_comment: (input) => {
      if (input.id !== undefined) {
        const comment = commentById(input.id)
        comment.body = input.body
        return structuredClone(comment)
      }
      const comment = {
        id: `comment-${comments.length + 1}`,
        ...(input.parentId === undefined
          ? commentParent('save_comment', input)
          : replyTo(commentById(input.parentId))),
        body: input.body,
      }
      comments.push(comment)
      return structuredClone(comment)
    },
  }

  return {
    call(tool, input = {}) {
      const offered = tools.find((t) => t.name === tool)
      if (!offered) {
        unknownCalls.push({ tool, input: structuredClone(input) })
        fail(`Unknown tool: ${tool}. The fake Linear does not offer it.`)
      }

      // An argument the tool does not take is refused, as the real connector
      // refuses it (each tool here takes the arguments the real one does), and
      // it is not an unknown call: the caller reads the error and calls again.
      const { properties, required } = offered.inputSchema
      const extra = Object.keys(input).filter((key) => !Object.hasOwn(properties, key))
      if (extra.length > 0) {
        fail(
          `${tool}: unknown argument ${extra.join(', ')}. It takes: ${Object.keys(properties).join(', ')}.`,
        )
      }
      for (const key of required) {
        if (input[key] === undefined) fail(`${tool}: ${key} is required`)
      }

      const result = handlers[tool](input)
      if (tool.startsWith('save_')) writes.push({ tool, input: structuredClone(input) })
      return result
    },

    state() {
      return structuredClone({
        teams,
        statuses,
        projectStatuses,
        labels,
        projects,
        issues,
        comments,
        writes,
        unknownCalls,
      })
    },
  }
}
