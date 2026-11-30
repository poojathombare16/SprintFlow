# SprintNest – Project Management & Sprint Tracking Tool

SprintNest is a lightweight, Jira-inspired project management application designed to make planning, tracking, and managing software development tasks easier. It provides a clean Kanban board, sprint management, backlog tracking, and project analytics in one place.

I built SprintNest using **HTML, CSS, and JavaScript**, focusing on a responsive user interface, smooth interactions, and practical project management features. The application runs directly in the browser without requiring any frameworks, build tools, or backend setup. All project data is stored locally using the browser's LocalStorage, allowing users to manage their work even offline.

## Key Features

### 1. Kanban Board
- Organize tasks across four stages: To Do, In Progress, In Review, and Done.
- Move and reorder tasks using drag-and-drop functionality.
- Filter tasks by assignee, type, and priority.
- Track sprint progress with a visual progress indicator.

### 2. Issue Management
- Create and manage Tasks, Stories, Bugs, and Epics.
- Set priorities, assignees, story points, due dates, and labels.
- Add descriptions, comments, and subtasks.
- Track subtask completion with progress indicators.
- Automatically generate unique issue IDs.
- Delete issues with an option to undo the action.

### 3. Backlog & Sprint Management
- Create, edit, start, and complete sprints.
- Set sprint goals and timelines.
- Move issues between the backlog and active sprints.
- Automatically return unfinished issues to the backlog when a sprint is completed.

### 4. Project Dashboard & Analytics
- Monitor project activity through an interactive dashboard.
- View sprint burndown charts and task status distribution.
- Track open issues by priority.
- Monitor team workload and recent project activity.

### 5. Additional Features
- Dark and light themes.
- Search and keyboard shortcuts for faster navigation.
- Import and export project data using JSON backups.
- Reset the application with sample project data.
- Responsive design with support for reduced-motion preferences.

## Tech Stack

- **HTML5** – Application structure
- **CSS3** – Responsive layouts, themes, and animations
- **JavaScript (ES6+)** – Application logic and interactive functionality
- **LocalStorage** – Persistent browser-based data storage

## Getting Started

SprintNest does not require a complex installation process.

1. Download or clone the project.
2. Open the project folder.
3. Launch `index.html` in your preferred browser.

Alternatively, run a local development server using `npx serve` or `python -m http.server`.

## What I Learned

Building SprintNest helped me strengthen my understanding of JavaScript, DOM manipulation, browser storage, event handling, drag-and-drop interactions, and responsive UI development. It also gave me practical experience in designing a project management workflow inspired by tools used by real software development teams.

**SprintNest – Plan smarter. Track progress. Ship better.**