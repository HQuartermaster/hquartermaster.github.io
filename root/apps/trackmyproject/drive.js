/*
	TrackMyProject - Simple task tracker built with HTML/CSS/JS
	Siddharth Gautam, 2026
	
	drive.js
	Read and write the app’s single private JSON file in Google Drive.
*/

const FILE_NAME = "trackmyproject.json";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";

/* Keep Drive errors distinct from local parsing and network errors. */
async function requestDrive(token, url, options = {}) {
	const response = await fetch(url, {
		...options,
		cache: "no-store",
		headers: { ...options.headers, Authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(15000)
	});

	if (!response.ok) {
		const error = new Error(`Google Drive request failed (${response.status}).`);
		error.status = response.status;
		throw error;
	}

	return response;
}

/* A missing file is an empty workspace. Read failures propagate to the UI. */
export async function loadDriveFile(token) {
	const query = new URLSearchParams({
		spaces: "appDataFolder",
		q: `name = '${FILE_NAME}' and trashed = false`,
		fields: "nextPageToken,files(id)"
	});

	let file_id = null;
	do {
		const response = await requestDrive(token, `${FILES_URL}?${query}`);
		const page = await response.json();

		for (const file of page.files) {
			if (file_id) {
				throw new Error("Google Drive contains multiple TrackMyProject files.");
			}

			file_id = file.id;
		}

		query.delete("pageToken");
		if (page.nextPageToken) {
			query.set("pageToken", page.nextPageToken);
		}
	} while (query.has("pageToken"));

	if (!file_id) {
		return { id: null, json: null };
	}

	const response = await requestDrive(token, `${FILES_URL}/${encodeURIComponent(file_id)}?alt=media`);
	return { id: file_id, json: await response.text() };
}

/* Write a snapshot to the file already checked by the sync loop. */
export async function uploadDriveFile(token, file_id, json) {
	if (!file_id) {
		return createDriveFile(token, json);
	}

	const file_path = `${UPLOAD_URL}/${encodeURIComponent(file_id)}`;
	await requestDrive(token, `${file_path}?uploadType=media&fields=id`, {
		method: "PATCH",
		headers: { "Content-Type": "application/json" },
		body: json
	});

	return { id: file_id, json };
}

/* Drive requires multipart/related to send the file name and JSON together. */
async function createDriveFile(token, json) {
	const boundary = crypto.randomUUID();
	const metadata = { name: FILE_NAME, mimeType: "application/json", parents: ["appDataFolder"] };
	const body = [
		`--${boundary}`,
		"Content-Type: application/json; charset=UTF-8",
		"",
		JSON.stringify(metadata),
		`--${boundary}`,
		"Content-Type: application/json; charset=UTF-8",
		"",
		json,
		`--${boundary}--`,
		""
	].join("\r\n");

	const response = await requestDrive(token, `${UPLOAD_URL}?uploadType=multipart&fields=id`, {
		method: "POST",
		headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
		body
	});

	const file = await response.json();
	return { id: file.id, json };
}

