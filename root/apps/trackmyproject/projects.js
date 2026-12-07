/*
	TrackMyProject - Simple task tracker built with HTML/CSS/JS
	Siddharth Gautam, 2026
	
	projects.js
	Compact project log format and project and task data operations.
*/

const FORMAT_VERSION = 1;
const DEFAULT_TITLE = "New Project";
const MAX_TIMESTAMP = 8640000000000;

/* Disk format: [version, [[project title, [[Unix seconds, task text]]]]]. */
export function readProjects(json) {
	if (json === null) {
		return [];
	}

	const data = JSON.parse(json);
	if (!Array.isArray(data) || data.length !== 2 || data[0] !== FORMAT_VERSION ||
			!Array.isArray(data[1]) || !data[1].every(isProject)) {
		throw new Error("TrackMyProject could not read the saved file format.");
	}

	return data[1];
}

export function writeProjects(projects) {
	return JSON.stringify([FORMAT_VERSION, projects]);
}

function isProject(project) {
	return Array.isArray(project) && project.length === 2 &&
		typeof project[0] === "string" && project[0].trim().length > 0 &&
		Array.isArray(project[1]) && project[1].every(isTask);
}

function isTask(task) {
	return Array.isArray(task) && task.length === 2 &&
		Number.isSafeInteger(task[0]) && Math.abs(task[0]) <= MAX_TIMESTAMP &&
		typeof task[1] === "string" && task[1].trim().length > 0;
}

/* Pick the first available default name, including names freed by deletion. */
export function addProject(projects) {
	const titles = new Set(projects.map(function getTitle(project) {
		return project[0];
	}));

	let title = DEFAULT_TITLE;
	let suffix = 1;

	while (titles.has(title)) {
		title = `${DEFAULT_TITLE} (${suffix})`;
		suffix += 1;
	}

	projects.push([title, []]);
	return projects.length - 1;
}

export function addTask(project, text) {
	const timestamp = Math.floor(Date.now() / 1000);
	project[1].push([timestamp, text]);
}

