# Android wrapper

Novel Crawler remains a Next.js web application. The Android APK is a Capacitor shell that loads the deployed web app URL in its native WebView.

## Build an APK without a local computer

1. Deploy the current web app to Vercel.
2. Open the repository's **Actions** tab on GitHub.
3. Select **Build Android APK** and choose **Run workflow**.
4. Enter the deployed app URL, including `https://`.
5. Wait for the workflow to finish.
6. Open the workflow run, download the `novel-crawler-debug-apk` artifact, extract it, and install `app-debug.apk` on Android.

The workflow currently creates a debug APK for personal installation. It does not sign a Play Store release.

## Source-site WebView capture

On Android, TOC creation and chapter fetching first use the existing server-side fetch pipeline. If that request fails because of a CAPTCHA, Cloudflare challenge, or transport error, the app opens the source URL in a separate in-app Android WebView. Capture is manual:

- The WebView runs the source site's JavaScript and keeps cookies in Android's app-private WebView cookie store.
- The user can wait for the page, complete a CAPTCHA, expand a table of contents, or move between TOC pages.
- The page is sent into the app only after the user taps the confirm/send button in the WebView. The plugin does not auto-submit the rendered document.
- For TOC capture, the WebView can follow same-origin pagination after confirmation and return the collected pages to `/api/toc`.
- Captured HTML and the final page URL go to the existing TOC/chapter parser. The normal storage and chapter-cache flow remains unchanged.

On the project page, later chapter fetches reuse the same WebView preference. Hidden prefetch is tried first so a bulk fetch does not open a visible WebView for every chapter; if that capture still needs a challenge, the visible WebView opens for manual confirmation.

After WebView succeeds for a project, the app remembers that project's preferred fetch method on that device and tries WebView first for its later chapters. This preference is local to the app; it is not written to Supabase. Cookies are never copied into Supabase or sent as cookie headers to the Next.js server.

The WebView only accepts HTTP(S) navigation. It is still possible for a site to block embedded WebViews, require repeated CAPTCHA checks, or change its page structure; this is a fallback, not a guarantee that every anti-bot system can be bypassed.

## Prototype limitation

The APK currently loads the deployed app using Capacitor's `server.url` setting. Capacitor documents this setting as a development/live-reload mechanism rather than a production deployment strategy. It is being used for the first personal prototype so the app can be built from GitHub Actions without a local computer; it should be replaced with a production-oriented shell/deployment arrangement before treating the APK as a stable release.
