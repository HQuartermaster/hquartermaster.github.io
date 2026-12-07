# TrackMyProject

TrackMyProject is a static app written in HTML, CSS, and JavaScript. It needs a Google OAuth web client and a static HTTP server.

## Google setup

1. In a Google Cloud project, enable the Google Drive API and configure the Google Auth Platform branding, audience, and data access. If the audience is External and the app is in Testing, add your account as a test user.
2. Create an OAuth client of type **Web application**. For local testing, add `http://localhost` and `http://localhost:8000` as authorized JavaScript origins. For hosting, add the site's HTTPS origin. Use the [Google client setup guide](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid).
3. Paste the public client ID into the `google-client-id` meta tag in `index.html`. Leave the client secret in Google Cloud. The popup flow uses `openid`, `profile`, and `https://www.googleapis.com/auth/drive.appdata`.
4. Serve this directory over HTTP. For example, with Python installed, run `python -m http.server 8000 --bind localhost` in the project directory, then open [TrackMyProject locally](http://localhost:8000).

## Use

Sign in with Google, then use **+** to create a project. Enter a task and press **Enter** or click **Add**. Enter `*bold*` or `_italic_` within a task for basic formatting. Double-click the project title to rename it, or focus the title and press Enter. Task edits preserve the original timestamp, which is shown in the browser’s local time.

## Storage format

A single `trackmyproject.json` file holds all projects and tasks for the signed-in account in the [Drive app-data folder](https://developers.google.com/workspace/drive/api/guides/appdata). For example:

```json
[1,[["New Project",[[1795737600,"Wrote the *first* draft."]]]]]
```

The first number is the format version. Each project holds its title and an ordered list of tasks. Each task holds the creation time in Unix seconds and the original text. The app writes the file without indentation after a change.

