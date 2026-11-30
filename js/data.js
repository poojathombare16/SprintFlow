/* SprintNest — constants and demo seed data */
(function () {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const off = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };

  const TYPES = [
    { id: 'task', name: 'Task' },
    { id: 'story', name: 'Story' },
    { id: 'bug', name: 'Bug' },
    { id: 'epic', name: 'Epic' }
  ];

  const PRIORITIES = [
    { id: 'critical', name: 'Critical', color: '#ef4444' },
    { id: 'high', name: 'High', color: '#f97316' },
    { id: 'medium', name: 'Medium', color: '#eab308' },
    { id: 'low', name: 'Low', color: '#38bdf8' }
  ];

  const STATUSES = [
    { id: 'todo', name: 'To Do', color: '#8c93b8' },
    { id: 'progress', name: 'In Progress', color: '#60a5fa' },
    { id: 'review', name: 'In Review', color: '#c084fc' },
    { id: 'done', name: 'Done', color: '#34d399' }
  ];

  const USERS = [
    { id: 'u1', name: 'Aarav Mehta', color: '#6366f1' },
    { id: 'u2', name: 'Meera Iyer', color: '#14b8a6' },
    { id: 'u3', name: 'Rohan Patil', color: '#f59e0b' },
    { id: 'u4', name: 'Sneha Kulkarni', color: '#ec4899' },
    { id: 'u5', name: 'Kabir Shah', color: '#3b82f6' }
  ];

  function makeSeed() {
    const now = Date.now();
    let n = 0;
    const mk = o => {
      n++;
      const t = now - (40 - n) * 3600000;
      return Object.assign({
        id: 'i' + n, num: n, key: 'NEST-' + n,
        title: '', desc: '', type: 'task', priority: 'medium', status: 'todo',
        assignee: null, points: 0, labels: [], due: '', sprintId: null,
        subtasks: [], comments: [], createdAt: t, updatedAt: t, order: n, doneAt: null
      }, o);
    };

    const issues = [
      // ---- Sprint 1 (active) ----
      mk({ title: 'Set up repository and CI pipeline', type: 'task', status: 'done', priority: 'high', points: 3,
           assignee: 'u1', sprintId: 's1', doneAt: off(-5), labels: ['devops'],
           desc: 'Create the monorepo, add linting, and run tests on every pull request.',
           subtasks: [{ id: 'a1', t: 'Create GitHub repo', done: true }, { id: 'a2', t: 'Add lint + test workflow', done: true }] }),
      mk({ title: 'Design login and signup screens', type: 'story', status: 'done', priority: 'medium', points: 5,
           assignee: 'u4', sprintId: 's1', doneAt: off(-4), labels: ['design', 'auth'] }),
      mk({ title: 'Implement JWT authentication API', type: 'story', status: 'done', priority: 'high', points: 8,
           assignee: 'u2', sprintId: 's1', doneAt: off(-2), labels: ['backend', 'auth'],
           comments: [{ id: 'c1', by: 'u1', text: 'Nice work! Refresh tokens are in a good place.', at: now - 2 * 86400000 }] }),
      mk({ title: 'Fix: password reset email not sending', type: 'bug', status: 'done', priority: 'critical', points: 2,
           assignee: 'u3', sprintId: 's1', doneAt: off(-1), labels: ['backend'] }),
      mk({ title: 'Build Kanban board component', type: 'story', status: 'progress', priority: 'high', points: 8,
           assignee: 'u1', sprintId: 's1', due: off(3), labels: ['frontend'],
           desc: 'Four columns with cards that show type, priority, points and assignee.',
           subtasks: [
             { id: 'b1', t: 'Column layout', done: true },
             { id: 'b2', t: 'Card component', done: true },
             { id: 'b3', t: 'Empty states', done: false },
             { id: 'b4', t: 'Responsive behaviour', done: false }
           ] }),
      mk({ title: 'Drag and drop cards between columns', type: 'task', status: 'progress', priority: 'high', points: 5,
           assignee: 'u5', sprintId: 's1', due: off(4), labels: ['frontend'] }),
      mk({ title: 'Issue detail modal with comments', type: 'story', status: 'review', priority: 'medium', points: 5,
           assignee: 'u4', sprintId: 's1', due: off(2), labels: ['frontend', 'design'],
           comments: [{ id: 'c2', by: 'u2', text: 'Looks great. Can we add keyboard shortcuts for Save?', at: now - 3 * 3600000 }] }),
      mk({ title: 'Fix: card flickers while dragging', type: 'bug', status: 'review', priority: 'medium', points: 2,
           assignee: 'u2', sprintId: 's1', labels: ['frontend'] }),
      mk({ title: 'Search and filters on the board', type: 'task', status: 'todo', priority: 'medium', points: 3,
           assignee: 'u3', sprintId: 's1', due: off(5), labels: ['frontend'] }),
      mk({ title: 'Toast notifications for actions', type: 'task', status: 'todo', priority: 'low', points: 2,
           assignee: 'u5', sprintId: 's1', labels: ['ux'] }),
      mk({ title: 'Dark mode theme', type: 'story', status: 'todo', priority: 'low', points: 3,
           assignee: 'u4', sprintId: 's1', labels: ['design'] }),
      mk({ title: 'Fix: board layout breaks on small phones', type: 'bug', status: 'todo', priority: 'critical', points: 3,
           assignee: 'u1', sprintId: 's1', due: off(-1), labels: ['mobile'] }),

      // ---- Sprint 2 (planned) ----
      mk({ title: 'Role based permissions', type: 'story', status: 'todo', priority: 'high', points: 8,
           assignee: 'u2', sprintId: 's2', labels: ['backend', 'security'] }),
      mk({ title: 'Slack integration for notifications', type: 'story', status: 'todo', priority: 'medium', points: 5,
           assignee: null, sprintId: 's2', labels: ['integration'] }),

      // ---- Backlog ----
      mk({ title: 'Epic: Reporting and insights', type: 'epic', status: 'todo', priority: 'medium', points: 13,
           labels: ['reports'], desc: 'Velocity, cycle time, and burnup reports for every sprint.' }),
      mk({ title: 'Export board as CSV', type: 'task', status: 'todo', priority: 'low', points: 3, labels: ['export'] }),
      mk({ title: 'Keyboard shortcuts cheat sheet', type: 'task', status: 'todo', priority: 'low', points: 2, labels: ['ux'] }),
      mk({ title: 'Email digest of overdue issues', type: 'story', status: 'todo', priority: 'medium', points: 5, assignee: 'u3' })
    ];

    const sprints = [
      { id: 's1', name: 'Sprint 1', goal: 'Ship a working board with login so the team can start using it.',
        start: off(-6), end: off(7), state: 'active' },
      { id: 's2', name: 'Sprint 2', goal: 'Permissions and integrations.',
        start: off(8), end: off(21), state: 'planned' }
    ];

    const activity = [
      { id: 'x1', text: 'NEST-4 moved to Done', at: now - 20 * 3600000 },
      { id: 'x2', text: 'NEST-7 moved to In Review', at: now - 5 * 3600000 },
      { id: 'x3', text: 'Sprint 1 started', at: now - 6 * 86400000 },
      { id: 'x4', text: 'NEST-3 moved to Done', at: now - 2 * 86400000 }
    ].sort((a, b) => b.at - a.at);

    return {
      version: 1,
      project: { name: 'Launchpad App', key: 'NEST' },
      theme: 'dark',
      counter: n,
      issues, sprints, activity
    };
  }

  window.NEST_DATA = { TYPES, PRIORITIES, STATUSES, USERS, makeSeed };
})();
