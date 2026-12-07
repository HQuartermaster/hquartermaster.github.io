/*
	TrackMyProject - Simple task tracker built with HTML/CSS/JS
	Siddharth Gautam, 2026
	
	google-sso.js
	Google account authorization and in-memory session credentials.
*/

const SCRIPT_URL = "https://accounts.google.com/gsi/client";
const USER_INFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const SCOPES = `openid profile ${DRIVE_SCOPE}`;

/* Load Google Identity Services before enabling the sign-in button. */
export async function loadGoogleSignIn() {
	if (!document.querySelector('meta[name="google-client-id"]').content.trim()) {
		throw new Error("Set the Google OAuth client ID in index.html to enable sign-in.");
	}

	if (window.google?.accounts?.oauth2) {
		return;
	}

	await new Promise(function loadScript(resolve, reject) {
		const script = document.createElement("script");
		script.src = SCRIPT_URL;
		script.onload = resolve;
		script.onerror = function rejectScript() {
			script.remove();
			reject(new Error("Could not load Google sign-in. Try again."));
		};
		document.head.append(script);
	});
}

/* Request a Drive token, then use Google's UserInfo endpoint to verify the account. */
export async function signIn(account_hint) {
	const client_id = document.querySelector('meta[name="google-client-id"]').content.trim();
	const oauth = window.google.accounts.oauth2;
	const token = await new Promise(function requestToken(resolve, reject) {
		const client = oauth.initTokenClient({
			client_id,
			scope: SCOPES,
			include_granted_scopes: false,
			callback: function receiveToken(response) {
				if (response.error || !oauth.hasGrantedAllScopes(response, "openid", DRIVE_SCOPE)) {
					reject(new Error("Google sign-in requires permission to access this app’s Drive data."));
					return;
				}

				resolve(response.access_token);
			},
			error_callback: function reportPopupError(error) {
				const message = error.type === "popup_closed"
					? "Google sign-in was closed."
					: "Could not open Google sign-in. Allow pop-ups and try again.";
				reject(new Error(message));
			}
		});

		client.requestAccessToken({
			prompt: account_hint ? "" : "select_account",
			login_hint: account_hint
		});
	});

	const response = await fetch(USER_INFO_URL, {
		headers: { Authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(15000)
	});

	if (!response.ok) {
		throw new Error("Could not verify your Google account. Try signing in again.");
	}

	const account = await response.json();
	if (!account.sub || (account_hint && account.sub !== account_hint)) {
		throw new Error("Reconnect with the Google account you were already using.");
	}

	return { token, account_id: account.sub };
}

