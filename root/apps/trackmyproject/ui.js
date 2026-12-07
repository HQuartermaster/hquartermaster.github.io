/*
	TrackMyProject - Simple task tracker built with HTML/CSS/JS
	Siddharth Gautam, 2026
	
	ui.js
	Render the tracker and handle sign-in, project selection, and editing.
*/

import { loadGoogleSignIn, signIn } from "./google-sso.js";
import { openWorkspace } from "./sync.js";
import { addProject, addTask } from "./projects.js";

const elements = {
	sign_in: document.getElementById("sign-in"),
	sign_out: document.getElementById("sign-out"),
	status: document.getElementById("status"),
	sync_status: document.getElementById("sync-status"),
	sync_label: document.getElementById("sync-label"),
	sync_actions: document.getElementById("sync-actions"),
	retry_sync: document.getElementById("retry-sync"),
	keep_local: document.getElementById("keep-local"),
	use_drive: document.getElementById("use-drive"),
	tracker: document.getElementById("tracker"),
	projects: document.getElementById("projects"),
	add_project: document.getElementById("add-project"),
	delete_project: document.getElementById("delete-project"),
	empty_projects: document.getElementById("empty-projects"),
	project: document.getElementById("project"),
	project_title: document.getElementById("project-title"),
	rename_project: document.getElementById("rename-project"),
	project_name: document.getElementById("project-name"),
	cancel_rename: document.getElementById("cancel-rename"),
	tasks: document.getElementById("tasks"),
	add_task: document.getElementById("add-task"),
	task_text: document.getElementById("task-text"),
	task_row: document.getElementById("task-row"),
	task_editor: document.getElementById("task-editor")
};

let google_ready = false;
let account_id = null;
let workspace = null;
let projects = [];
let project_index = -1;
let close_task_editor = null;

async function prepareSignIn() {
	elements.sign_in.disabled = true;

	try {
		await loadGoogleSignIn();
		google_ready = true;
		elements.status.textContent = "";
		elements.sign_in.disabled = false;
	} catch (error) {
		elements.status.textContent = error.message;
		elements.sign_in.disabled = !document.querySelector('meta[name="google-client-id"]').content.trim();
	}
}

/* Bind the cache to the verified account. Reconnecting only replaces the token. */
async function connectAccount() {
	if (!google_ready) {
		await prepareSignIn();
		return;
	}

	elements.sign_in.disabled = true;
	elements.sign_out.disabled = true;
	elements.status.textContent = "Connecting to Google…";

	try {
		const session = await signIn(account_id ?? undefined);
		if (workspace) {
			workspace.reconnect(session.token);
		} else {
			workspace = await openWorkspace(session, showWorkspace, setSyncStatus);
			account_id = session.account_id;
			workspace.start();
		}

		elements.sign_in.hidden = true;
		elements.sign_out.hidden = false;
		elements.status.textContent = "";
	} catch (error) {
		elements.status.textContent = error.message;
	} finally {
		elements.sign_in.disabled = false;
		elements.sign_out.disabled = false;
	}
}

function disconnectAccount() {
	workspace.close();
	workspace = null;
	account_id = null;
	projects = [];
	project_index = -1;
	elements.task_text.value = "";
	elements.project_name.value = "";
	elements.project_title.textContent = "";
	elements.status.textContent = "";
	elements.sync_status.hidden = true;
	elements.sync_actions.hidden = true;
	elements.tracker.hidden = true;
	elements.sign_out.hidden = true;
	elements.sign_in.hidden = false;
	elements.sign_in.textContent = "Sign in with Google";
	renderProjects();
	elements.sign_in.focus();
}

function showWorkspace(next_projects) {
	const title = projects[project_index]?.[0];
	projects = next_projects;
	if (projects[project_index]?.[0] !== title || project_index < 0) {
		project_index = projects.findIndex(function matchTitle(project) {
			return project[0] === title;
		});

		if (project_index < 0) {
			project_index = projects.length ? 0 : -1;
			elements.task_text.value = "";
		}
	}

	renderProjects();
	elements.tracker.hidden = false;
}

function setSyncStatus(state, message, action) {
	elements.sync_status.hidden = false;
	elements.sync_status.dataset.state = state;
	elements.sync_label.textContent = message;
	elements.sync_actions.hidden = action !== "retry" && action !== "conflict";
	elements.retry_sync.hidden = action !== "retry";
	elements.keep_local.hidden = action !== "conflict";
	elements.use_drive.hidden = action !== "conflict";

	if (action === "reconnect") {
		elements.sign_in.textContent = "Reconnect Google";
		elements.sign_in.hidden = false;
	}
}

/* Update the view as soon as the change is durable in the browser cache. */
function saveChange(update_projects) {
	const next_projects = structuredClone(projects);
	const next_index = update_projects(next_projects);

	try {
		workspace.save(next_projects);
		projects = next_projects;
		project_index = next_index;
		elements.status.textContent = "";
		return true;
	} catch (error) {
		elements.status.textContent = `Could not save this edit in the browser. ${error.message}`;
		return false;
	}
}

function retrySync() {
	workspace?.retry();
}

function chooseConflictCopy(keep_local) {
	const message = keep_local
		? "Replace the Drive copy with the records in this browser?"
		: "Replace the browser copy and discard its unsynced changes?";
	if (!window.confirm(message)) {
		return;
	}

	try {
		workspace.resolveConflict(keep_local);
		elements.status.textContent = "";
	} catch (error) {
		elements.status.textContent = error.message;
	}
}

function renderProjects() {
	elements.projects.replaceChildren();

	for (const [index, project] of projects.entries()) {
		elements.projects.add(new Option(project[0], String(index)));
	}

	const project = projects[project_index];
	elements.projects.disabled = !project;
	elements.delete_project.disabled = !project;
	elements.empty_projects.hidden = Boolean(project);
	elements.project.hidden = !project;
	elements.projects.selectedIndex = project_index;
	closeRename();

	if (project) {
		elements.project_title.textContent = project[0];
	}

	renderTasks();
}

function renderTasks() {
	close_task_editor = null;
	elements.tasks.replaceChildren();

	const project = projects[project_index];
	if (!project) {
		return;
	}

	project[1].forEach(appendTaskRow);

	elements.tasks.scrollTop = elements.tasks.scrollHeight;
}

function appendTaskRow(task) {
	const row = elements.task_row.content.firstElementChild.cloneNode(true);
	const time = row.querySelector("time");
	const task_text = row.querySelector(".task-text");
	const task_actions = row.querySelector(".task-actions");
	const [modify, remove] = task_actions.querySelectorAll("button");

	setTimestamp(time, task[0]);
	renderTaskText(task_text, task[1]);

	modify.addEventListener("click", function modifyTask() {
		openTaskEditor(row, task_text, task_actions, modify);
	});

	remove.addEventListener("click", function deleteTask() {
		if (!window.confirm("Delete this task?")) {
			return;
		}

		const index = getTaskIndex(row);
		if (saveChange(function removeTask(next_projects) {
			next_projects[project_index][1].splice(index, 1);
			return project_index;
		})) {
			row.remove();
			elements.tasks.focus();
		}
	});

	elements.tasks.append(row);
}

function getTaskIndex(row) {
	return Array.from(elements.tasks.children).indexOf(row);
}

function padDatePart(value) {
	return String(value).padStart(2, "0");
}

function setTimestamp(element, seconds) {
	const date = new Date(seconds * 1000);
	const day = padDatePart(date.getDate());
	const month = padDatePart(date.getMonth() + 1);
	const year = String(date.getFullYear()).padStart(4, "0");
	const hour = padDatePart(date.getHours());
	const minute = padDatePart(date.getMinutes());

	element.dateTime = date.toISOString();
	element.textContent = `[${day}/${month}/${year} ${hour}:${minute}]`;
}

/* Render the two markup delimiters as DOM elements and all input as literal text. */
function renderTaskText(element, text) {
	const markup = /\*([^*\n]+)\*|_([^_\n]+)_/g;
	let offset = 0;

	for (const match of text.matchAll(markup)) {
		const formatted = document.createElement(match[1] !== undefined ? "strong" : "em");
		formatted.textContent = match[1] ?? match[2];

		element.append(text.slice(offset, match.index), formatted);
		offset = match.index + match[0].length;
	}

	element.append(text.slice(offset));
}

/* Replace the selected task text with an inline editor until Save or Cancel. */
function openTaskEditor(row, task_text, task_actions, modify) {
	close_task_editor?.();

	const editor = elements.task_editor.content.firstElementChild.cloneNode(true);
	const input = editor.querySelector("input");
	const cancel = editor.querySelector('button[type="button"]');
	const original_text = projects[project_index][1][getTaskIndex(row)][1];
	input.value = original_text;

	function closeEditor() {
		editor.remove();
		task_text.hidden = false;
		task_actions.hidden = false;
		close_task_editor = null;
		modify.focus();
	}

	close_task_editor = closeEditor;
	cancel.addEventListener("click", closeEditor);
	editor.addEventListener("keydown", function cancelTaskEdit(event) {
		if (event.key === "Escape") {
			closeEditor();
		}
	});

	editor.addEventListener("submit", function saveTaskEdit(event) {
		event.preventDefault();

		const text = input.value.trim();
		if (!text) {
			input.focus();
			return;
		}

		if (text === original_text) {
			closeEditor();
			return;
		}

		const task_index = getTaskIndex(row);
		if (saveChange(function changeTaskText(next_projects) {
			next_projects[project_index][1][task_index][1] = text;
			return project_index;
		})) {
			task_text.replaceChildren();
			renderTaskText(task_text, text);
			closeEditor();
		} else {
			input.focus();
		}
	});

	task_text.hidden = true;
	task_actions.hidden = true;
	row.append(editor);
	input.focus();
	input.select();
}

function openRename() {
	elements.project_name.value = projects[project_index][0];
	elements.project_title.hidden = true;
	elements.rename_project.hidden = false;
	elements.project_name.focus();
	elements.project_name.select();
}

function closeRename() {
	elements.project_title.hidden = false;
	elements.rename_project.hidden = true;
}

function cancelRename() {
	closeRename();
	elements.project_title.focus();
}

function renameProject(event) {
	event.preventDefault();

	const title = elements.project_name.value.trim();
	if (!title) {
		elements.project_name.focus();
		return;
	}

	if (title === projects[project_index][0]) {
		cancelRename();
		return;
	}

	if (saveChange(function changeProjectTitle(next_projects) {
		next_projects[project_index][0] = title;
		return project_index;
	})) {
		elements.project_title.textContent = title;
		elements.projects.options[project_index].textContent = title;
		cancelRename();
	} else {
		elements.project_name.focus();
	}
}

function selectProject() {
	project_index = elements.projects.selectedIndex;
	elements.task_text.value = "";
	renderProjects();
}

function createProject() {
	if (saveChange(addProject)) {
		elements.task_text.value = "";
		renderProjects();
		elements.task_text.focus();
	}
}

function deleteProject() {
	const title = projects[project_index][0];
	if (!window.confirm(`Delete "${title}" and all its tasks?`)) {
		return;
	}

	if (saveChange(function removeProject(next_projects) {
		next_projects.splice(project_index, 1);
		return Math.min(project_index, next_projects.length - 1);
	})) {
		elements.task_text.value = "";
		renderProjects();
		elements.add_project.focus();
	}
}

function submitTask(event) {
	event.preventDefault();

	const text = elements.task_text.value.trim();
	if (!text) {
		elements.task_text.focus();
		return;
	}

	if (saveChange(function appendTask(next_projects) {
		addTask(next_projects[project_index], text);
		return project_index;
	})) {
		elements.task_text.value = "";
		appendTaskRow(projects[project_index][1].at(-1));
		elements.tasks.scrollTop = elements.tasks.scrollHeight;
	}

	elements.task_text.focus();
}

elements.sign_in.addEventListener("click", connectAccount);
elements.sign_out.addEventListener("click", disconnectAccount);
elements.retry_sync.addEventListener("click", retrySync);
elements.keep_local.addEventListener("click", function keepBrowserCopy() {
	chooseConflictCopy(true);
});
elements.use_drive.addEventListener("click", function useDriveCopy() {
	chooseConflictCopy(false);
});
window.addEventListener("online", retrySync);
window.addEventListener("offline", retrySync);
elements.projects.addEventListener("change", selectProject);
elements.add_project.addEventListener("click", createProject);
elements.delete_project.addEventListener("click", deleteProject);
elements.project_title.addEventListener("dblclick", openRename);
elements.project_title.addEventListener("keydown", function renameWithKeyboard(event) {
	if (["Enter", " ", "F2"].includes(event.key)) {
		event.preventDefault();
		openRename();
	}
});
elements.rename_project.addEventListener("submit", renameProject);
elements.rename_project.addEventListener("keydown", function cancelRenameWithKeyboard(event) {
	if (event.key === "Escape") {
		cancelRename();
	}
});
elements.cancel_rename.addEventListener("click", cancelRename);
elements.add_task.addEventListener("submit", submitTask);
prepareSignIn();

