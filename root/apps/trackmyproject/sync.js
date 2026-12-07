/*
	TrackMyProject - Simple task tracker built with HTML/CSS/JS
	Siddharth Gautam, 2026
	
	sync.js
	Keep a per-account browser cache and synchronize it with Drive.
*/

import { loadDriveFile, uploadDriveFile } from "./drive.js";
import { readProjects, writeProjects } from "./projects.js";

const CACHE_PREFIX = "trackmyproject:cache:v1:";
const EMPTY_PROJECTS = writeProjects([]);
const SYNC_DELAY = 350;
const FIRST_RETRY_DELAY = 3000;
const MAX_RETRY_DELAY = 60000;

/* One editing tab per account keeps cache commits separate from network requests. */
export async function openWorkspace(session, showProjects, showStatus) {
	const cache_key = CACHE_PREFIX + session.account_id;
	let release_lock;

	if (navigator.locks) {
		await new Promise(function acquireLock(resolve, reject) {
			navigator.locks.request(cache_key, { ifAvailable: true }, function holdLock(lock) {
				if (!lock) {
					reject(new Error("TrackMyProject is open in another tab. Close that tab and sign in again."));
					return;
				}

				return new Promise(function waitForClose(release) {
					release_lock = release;
					resolve();
				});
			}).catch(reject);
		});
	}

	let stored_cache;
	let cache;
	try {
		stored_cache = localStorage.getItem(cache_key);
		cache = parseCache(stored_cache);
	} catch (error) {
		release_lock?.();
		throw new Error("Could not read the TrackMyProject browser cache.", { cause: error });
	}

	let token = session.token;
	let timer;
	let retry_delay = FIRST_RETRY_DELAY;
	let running = false;
	let closed = false;
	let needs_sign_in = false;
	let conflict = null;

	function start() {
		if (cache) {
			showProjects(readProjects(cache.json));
		}

		scheduleSync(0);
	}

	/* Write the complete cache record before acknowledging an edit in the UI. */
	function storeCache(next_cache) {
		if (localStorage.getItem(cache_key) !== stored_cache) {
			throw new Error("The browser cache changed in another tab. Reopen TrackMyProject to continue.");
		}

		const next_stored_cache = JSON.stringify(next_cache);
		localStorage.setItem(cache_key, next_stored_cache);
		stored_cache = next_stored_cache;
		cache = next_cache;
	}

	function save(projects) {
		storeCache({ ...cache, json: writeProjects(projects) });
		scheduleSync(SYNC_DELAY);
	}

	function scheduleSync(delay) {
		if (closed || needs_sign_in || conflict) {
			return;
		}

		clearTimeout(timer);
		if (!navigator.onLine) {
			showStatus("failed", "Offline. Drive sync will resume when the connection returns.");
			return;
		}

		showStatus("syncing", "Syncing");
		if (!running) {
			timer = setTimeout(syncDrive, delay);
		}
	}

	function retry() {
		retry_delay = FIRST_RETRY_DELAY;
		scheduleSync(0);
	}

	function reconnect(next_token) {
		token = next_token;
		needs_sign_in = false;
		retry();
	}

	function close() {
		closed = true;
		token = null;
		clearTimeout(timer);

		if (!running) {
			release_lock?.();
		}
	}

	function hasChanges() {
		return cache.json !== (cache.base.json ?? EMPTY_PROJECTS);
	}

	function acceptRemote(remote_file) {
		const json = remote_file.json ?? EMPTY_PROJECTS;
		const refresh_view = cache?.json !== json;
		const remote_projects = readProjects(json);
		storeCache({ base: remote_file, json, attempt: null });

		if (refresh_view) {
			showProjects(remote_projects);
		}
	}

	/* Check the saved baseline, then upload one snapshot while edits continue locally. */
	async function syncDrive() {
		running = true;
		let saved = false;

		try {
			const remote_file = await loadDriveFile(token);
			if (closed) {
				return;
			}

			if (!cache || (!hasChanges() && cache.attempt === null)) {
				acceptRemote(remote_file);
			} else {
				await syncChanges(remote_file);
			}

			saved = !conflict;
		} catch (error) {
			if (!closed) {
				handleFailure(error);
			}
		} finally {
			running = false;
			if (closed) {
				release_lock?.();
			}
		}

		if (closed || !saved) {
			return;
		}

		retry_delay = FIRST_RETRY_DELAY;
		if (hasChanges()) {
			scheduleSync(SYNC_DELAY);
		} else if (navigator.onLine) {
			showStatus("synced", "Synced");
		} else {
			scheduleSync(0);
		}
	}

	async function syncChanges(remote_file) {
		const { base, attempt } = cache;
		const remote_json = remote_file.json ?? EMPTY_PROJECTS;
		const matches_base = remote_file.id === base.id && remote_file.json === base.json;
		const matches_attempt = attempt !== null && remote_file.json === attempt &&
			(base.id === null || remote_file.id === base.id);

		if (remote_json === cache.json) {
			acceptRemote(remote_file);
			return;
		}

		if (!matches_base && !matches_attempt) {
			readProjects(remote_json);
			conflict = remote_file;
			showStatus("failed", "Drive was updated elsewhere. Choose which copy to keep.", "conflict");
			return;
		}

		const snapshot = cache.json;
		storeCache({ ...cache, base: remote_file, attempt: snapshot });
		const uploaded_file = await uploadDriveFile(token, remote_file.id, snapshot);
		if (!closed) {
			storeCache({ ...cache, base: uploaded_file, attempt: null });
		}
	}

	function handleFailure(error) {
		if (error.status === 401) {
			needs_sign_in = true;
			showStatus("failed", "Google sign-in expired. Reconnect to resume sync.", "reconnect");
			return;
		}

		showStatus("failed", `Drive sync failed. ${error.message}`, "retry");
		const temporary = error instanceof TypeError || error.name === "TimeoutError" ||
			error.status === 408 || error.status === 429 || error.status >= 500;
		if (temporary && navigator.onLine) {
			timer = setTimeout(retryInBackground, retry_delay);
			retry_delay = Math.min(retry_delay * 2, MAX_RETRY_DELAY);
		}
	}

	function retryInBackground() {
		scheduleSync(0);
	}

	/* Acknowledge the last observed remote copy only after the user's choice. */
	function resolveConflict(keep_local) {
		if (!conflict) {
			return;
		}

		if (keep_local) {
			storeCache({ ...cache, base: conflict, attempt: null });
		} else {
			acceptRemote(conflict);
		}

		conflict = null;
		retry();
	}

	return { start, save, reconnect, close, retry, resolveConflict };
}

/* Refuse to overwrite an unreadable cache that might contain unsynced records. */
function parseCache(stored_cache) {
	if (stored_cache === null) {
		return null;
	}

	const cache = JSON.parse(stored_cache);
	const { base, json, attempt } = cache;
	if (typeof json !== "string" || (attempt !== null && typeof attempt !== "string") ||
		!base || (base.id !== null && typeof base.id !== "string") ||
		(base.id === null ? base.json !== null : typeof base.json !== "string")) {
		throw new Error("Invalid browser cache.");
	}

	readProjects(json);
	readProjects(base.json);
	readProjects(attempt);
	return cache;
}

