# Little Linguist — Handover Note (v2.22.0)

A PWA that teaches a young child Gungbe and Yoruba alongside English.
Live: https://ssseyon.github.io/Gungbe-Yor/
Repo: ssseyon/Gungbe-Yor
Deployed exclusively via the GitHub web UI — no CLI, no npm, no build pipeline.

---

## Current state

- Current version: v2.15.0 (child's side rebuilt around the clips: new home, games, animated story, clips that recover; v2.14.1: recordings download in batches, about seven times faster; v2.14.0: real passphrase, suggestions with admin approval, offline-safe edits, working backup and restore, faster start)
- index.html + sw.js + app.json (version must match APP_VERSION), served by GitHub Pages from main. words.json and version.json stay in the repo only for devices still on v2.13.x; the app no longer reads them.
- GIFs/ holds phrase animations. videos/ holds full-length videos (under 100MB each), added in Parent Zone > Stories > GitHub file.
- firestore.rules and storage.rules are pasted into the Firebase console, not deployed by GitHub. v2.14.0 NEEDS the new firestore.rules, Email/Password sign-in switched on, and the admin user created. Publish rules BEFORE the code.

---

## v2.14.0: who can change what (READ THIS FIRST, it replaces older notes)

- Admin = the passphrase was accepted. The app shows one passphrase box; behind it is a single Firebase Auth account (ADMIN_LOGIN, not a real mailbox) whose password IS the passphrase. isAdmin() in firestore.rules names the same address. To change the passphrase: delete that user in the console and add it again with the same email. The rules are the protection. The app finds out by trying to list `suggestions`; ll_admin_ok remembers it for offline use. The old passphrase, which was written in the public code, is gone and must not be reused.
- Anyone else can edit words and phrases, record, and add pictures in Parent Zone, but each change becomes a document in `suggestions` and nothing changes until an admin approves it (Parent Zone > Approve). Stories, videos, Review, backup and archive are admin only.
- Suggested recordings and pictures wait on the sender's device under `<key>__sug` (SUG_SUFFIX). Never upload, export or play those to the child.
- Every edit goes through submitChange (commitWords / commitFrames), which works out small ops with diffList: {t:'word'|'frame'|'filler', op:'add'|'edit'|'delete', id, item | set+was, frameId}.
  - Admin: ops go in the outbox (ll_outbox_v1), apply on screen at once, and are merged into the newest online list in a transaction (fsCommitOps). mergeRemoteWords/Frames lay the outbox over every incoming snapshot, so offline edits survive.
  - Visitor: ops are queued in ll_my_suggestions (queued, pending, approved, declined, failed) and shown only in their own Parent Zone.
- flushOutbox and flushSuggestions run on launch, on reconnecting, on returning to the app and every minute. Both are safe to repeat.
- cleanSuggestedOp rebuilds a suggestion from known fields before it reaches the live list. A new word or phrase field must be added to LIST_FIELDS and to sanitiseWords / sanitiseFrames.
- Recording versions: ll_config/audio has v: {key: time}. Devices keep ll_clip_versions and fetch a clip again when v is newer. Clips recorded before v2.14.0 have no v: "Download all recordings again" (Settings > Updates) covers those once per device. Picture refs are img_<id>#<time> for the same reason; use refKey(ref) to get the storage key.
- Recordings download through downloadClips: 25 per request over the public Firestore REST address, three requests at once, her language first, falling back to one by one if a batch fails.
- All sound goes through `playback`. Its ticket cancels a slow clip when she has moved on. Never create an Audio element elsewhere for words.
- Yoruba words with no recording are hidden from the child unless the device has a real Yoruba voice or a voice URL is set. Never read Yoruba in another language's voice.
- Quiz: wrong answers never share sound, meaning or icon with the right one (clash), and are topped up from other topics. All its timers go through later().
- Imported stories run in an iframe with sandbox="allow-scripts" ONLY, plus a throwaway localStorage. NEVER add allow-same-origin: every app at ssseyon.github.io would be readable by the story.
- Start-up: the app source sits in <script type="text/plain" id="app-src">. The loader at the end compiles it once with Babel and keeps the result in the cache little-linguist-compiled, keyed by a fingerprint of the source.
- Backup (Settings > Backup) saves words, phrases, stories, recordings and pictures in one file. Restore brings back missing items and reverts changed ones, and keeps anything newer. Videos are not in it.
- Shared address: only ever delete caches starting little-linguist- and service workers under /Gungbe-Yor. The other apps follow the same rule since December 2026.
- Libraries stay at React 18 and Firebase compat: React 19 has no browser-ready build, so moving needs a build step.

---

## v2.15.0: the child's side rebuilt around the family's own clips (about age 4)

Part 1 of a three-part redesign. Part 2 = adult side. Part 3 = phrase and story builders. The owner wants a proper modern look like the phrase clips: NO village, no hand-drawn characters, no floating emoji. Child home (decided 2026-12-22): Titi plus five equal activity cards painted in Gemini (art/card-*.webp, sources in Latest/Art). Tapping one makes Titi hop onto it, then its picture grows to fill the screen (KidHome). No map or path: too hard for a four-year-old.

- KidZone view 'menu' is <KidHome/>: Titi's bubble with the next activity, cards Stories (wide), Listen, Words, Talk, Games, and today's stars under the language switch (v2.15.1). Children are NOT taught to read the language: GameFirstLetter, GameFindWord and GameBuild are kept in the code for the adult side only, and every child game says its word by itself. Views: area_<id>, g_<game>, story_<id>.
- Styles: <style id="kid-css">, classes v-*. Plain CSS, NOT Tailwind, so nothing gets purged. The two worlds only change the accent colour (data-world on <html>). Icons are VIcon.
- V_STORIES pages are either a clip ({clip}) or a painted scene ({bg, who, tap, say}), v2.16.0. VScene draws a scene (1000x1000, feet at x,y, nothing below y 880 shown because Gemini pictures have a mark there), VActor moves a person: pose, on (pose from a spoken line onwards), from + walk (walks in), find (she must find it). Cut-outs are art/<titi|mummy|boy|dog>-<pose>.webp; V_SIZE holds their sizes. A story only shows when every line is recorded in the chosen language.
- VClip shows every clip: still first (art/clip-<name>.webp, listed in V_ART), then the video. It retries by itself after a failure. Use it for any new clip. A clip without a still works but shows a shimmer first.
- Clips and stills live in the cache 'little-linguist-media', which app updates must NOT delete. warmClips fetches them ahead. sw.js only ever keeps complete files.
- Games run on VRounds. READING RULE: vReadable only lets a Yoruba word into reading games if it has real tone marks or is verified; once 12 are verified, only verified words are used.
- Echo recordings stay in memory only: never saved or sent. The microphone is released on stop, after 5 seconds and on leaving.
- Stories are data in V_STORIES: clip, easy English, and ids of recorded lines (words, or phrases as sf_<phrase>_<word>). A story shows only when every line is recorded in the chosen language.

---

## v2.17.0: the adult side (live 2026-12-22)

- Opens from "For adult learners" on the start screen (mode `adult`, `AdultZone`). Styles in `<style id="adult-css">`, classes a-*.
- Tabs: Today (one session, Quick review, four topics, My level), Phrases (by topic, search ignores accents), Games (Make a sentence, Find the word, First letter, plus Talking drum for Yoruba).
- Lessons are in `A_UNITS`: `say` (to learn), `hear` (only to understand), `talk` (conversation). All are recording ids. A lesson needs 3 recorded lines; a conversation shows only when EVERY line is recorded in that language.
- Level per language: Yoruba starts as "I understand some" (recall, then speak), Gungbe as "New to it" (shown first, picks replies).
- Progress is in `ll_adult_v1` (per profile): cards {b: step, d: day due}, done, level, lang. Gaps are in `A_GAPS`.
- `vGrown.on` is true while an adult plays a shared game: no stars, stickers or confetti.
- Recordings of the learner are never saved or sent. The app never marks pronunciation.

## v2.18.0: phrase builder and story maker

- PhraseManager (build1.jsx) replaced. A frame with `topic` and NO fillers is a WHOLE phrase; its recordings are `sf_<frameId>_<lang>`. `topic` is in sanitiseFrames and LIST_FIELDS.frame. Patterns with fillers are unchanged.
- Recorded whole phrases become adult lessons by themselves (3 or more in a topic, about five each). Topic `story` is only for story lines. Children never see whole phrases outside a story.
- Paste a list (admin): tables from a document, a spreadsheet or text. Same English = a correction; empty boxes never wipe anything; conversation tables (a "Who" column) are skipped.
- StoryMaker (build2.jsx): stored in the stories store and story_links/story_chunks like other stories, html starts with `S_MARK`. Converted by sStory() to the V_STORIES shape. Children see it only when published (syncedAt) and every line is recorded in that language. Working draft: `ll_scene_draft_v1`.
- New people, places or poses: add the webp files to art/, then S_CAST, S_PLACES or S_POSES.

## Architecture

Stack: React 18 (CDN unpkg); @babel/standalone@7.24.7 (CDN, classic JSX runtime, PINNED, loaded only when a new version needs compiling); inlined purged Tailwind v3.4.1; Firebase Firestore + Auth (compat SDK 10.12, gstatic); IndexedDB v5 (audio_files, stories, videos); canvas-confetti inlined.

Updates: app.json is checked on launch, every 5 min and on returning to the app; a newer version shows the Reload bar. Words, phrases, recordings and pictures arrive live from Firestore.

Version bump on every change: APP_VERSION in index.html and app.json. Bump CACHE_NAME in sw.js when sw.js changes. Both footers read APP_VERSION.

---

## Phrase frame sync (Firestore) — IMPORTANT, reworked through v2.9.10

Phrase frames (templates + fillers, including each filler's GIF/video file name) live in a single Firestore document: collection `ll_config`, doc `frames`, shape `{ frames: [...], updatedAt }`. This is how phrases sync across devices. Words and audio still travel in words.json; only frames use Firestore live-sync.

- WRITE: see submitChange in the v2.14.0 section. The passive effect on [frames] saves to localStorage only.
- Every save runs frames through sanitiseFrames() FIRST. This rebuilds every frame and filler from known string fields (id, en, yoruba, gungbe, and filler.imageUrl). REASON: Firestore rejects any undefined value with "invalid-argument: Property array contains an invalid nested entity", which silently blocked ALL frame syncing (a filler saved before imageUrl existed had imageUrl: undefined). Sanitising is what fixed sync. Do not remove it. If you add a new field to a frame or filler, ADD IT TO sanitiseFrames too or it will not sync.
- READ / REAL-TIME: fsListenFrames(onFrames) uses Firestore onSnapshot to fire immediately with the current cloud value and again the instant ANY device saves. An App-level effect subscribes on mount and unsubscribes on unmount. This replaced the old 5-minute poll + focus-pull; sync is now ~1s, not up to 5 min.
- MERGE (reworked v2.12.1): mergeRemoteFrames(remote) is now authoritative-REPLACE, exactly like mergeRemoteWords. If the cloud doc is missing or empty it is ignored (empty-guard, so a cleared cloud can't wipe a device); otherwise local is replaced with sanitiseFrames(remote). Comparison is done on canonical (sanitised) shapes so an echo of our own save returns the same reference (no churn) and a device whose fillers lack the imageUrl key doesn't thrash. This replaced the old additive merge, which could never propagate a delete (a deleted frame looked like a remote "new one" to re-add, then got re-committed).

Firestore rules note: the ll_config/frames write rule is intentionally permissive on shape (allow write if docId == 'frames'). An earlier over-strict rule (hasOnly/size checks) could reject valid merge writes and was a red herring during debugging. The actual blocker was the undefined-value error above, fixed by sanitiseFrames.

Who may write is described in the v2.14.0 section.

---

## Deleted-items archive (words + phrases), sync indicator, missing-audio badges (v2.12.x)

Deletes are no longer destructive. `archiveItem` (App level) pushes a copy of the
deleted word/frame/filler into `archive` state (persisted to `ll_archive_v1`)
before the delete goes through commitWords/commitFrames. Settings > Archive
(admin only) lists every entry with Restore (re-inserts via commitWords/
commitFrames, i.e. it re-syncs to the cloud like any other edit) and a
per-item permanent-delete, plus an "Empty archive" bulk action. Restoring a
`filler` whose parent phrase was itself deleted is blocked with a message
telling the admin to restore the phrase first (the filler has nowhere to
attach otherwise).

Header sync dot (`syncState`: synced/syncing/offline) is driven by an
in-flight-write counter (`beginSync`/`endSync`) wrapped around every
`commitWords`/`commitFrames`/`uploadAudioToCloud` cloud write, plus
`online`/`offline` window events. Purely cosmetic — it does not gate writes.

Missing-audio badges on word rows and phrase-filler rows read
`availableAudioKeys` (App level: union of local IndexedDB keys and
`cloudAudioKeys`) and show an amber "no audio / no Y / no G" chip when a
`<id>_yoruba` or `<id>_gungbe` key is absent. Purely informational, mirrors
what Health Check already finds but inline on the row.

The Cloud Sync card in Settings collapses to a one-line "All words and
recordings synced" once every local audio key with a `_yoruba`/`_gungbe`
suffix is also present in `cloudAudioKeys` (`audioMigrated`, derived state);
a "Sync now" link re-expands it to the full Publish/Upload buttons.

Landing screen background gradient and floating emoji set now come from
`THEMES[currentTheme]` (`theme.landingGradient`, `theme.bgIcons`) instead of
a hardcoded purple/pink gradient and fixed emoji list, so the "Choose your
world" picker on Landing visibly changes the screen it sits on, not just its
own highlight state. `landingGradient` is a new THEMES field distinct from
`bgGradient` (which is the pastel background used everywhere else via the
`Background` component) — Landing needs a more saturated, opaque gradient
since it fully overlays `Background`.

---

## v2.13.0 feature packages (orthography, profiles, TTS, quiz ramp, errors, images)

Six packages shipped together. All schema changes are backwards compatible
(missing fields default), so an older device cannot corrupt newer data.

**IMPORTANT — multiple field strippers.** A new word field must be added to BOTH
`sanitiseWords` (~line 855, the Firestore-save shape) AND it must survive
`mergeRemoteWords` (~line 2264). mergeRemoteWords was rewritten to route through
`sanitiseWords(remote)` so the two can never diverge again — previously it had its
own inline `.map()` that silently dropped any new field, and because the words
listener fires on every snapshot it reverted admin edits within a tick. If you add
a word field and it "won't stick", this is why.

- **P1 Orthography (Review tab).** New `verified` boolean on words. New admin-only
  Review tab in Parent Zone: unverified/flagged counts, filter chips
  (Unverified / No tone marks / All), per-word Verify toggle. `hasToneMarks(s)`
  (NFD + combining-marks regex) flags any non-empty Yoruba/Gungbe form with no tone
  marks (rose badge on rows too). Add/Edit word forms have a diacritic keyboard
  strip (`renderDiacriticBar`, inserts à á ẹ ọ ṣ … + bare combining grave/acute at
  the caret via `insertChar`, using data-form/data-field on the focused input).
  Language fields are NFC-normalised on save (`toNFC`, in sanitiseWords + save
  handlers). The tooling is for correcting data — it does NOT change any existing
  strings itself.
- **P2 Learner profiles.** `ll_profiles_v1` ([{id,displayName,avatar,createdAt}])
  + `ll_active_profile_v1`. Per-child PROGRESS keys are namespaced via `nsKey(base)`
  → `base:<profileId>` (see PROFILE_NS_KEYS: ll_stats, ll_stickers, ll_missed_words,
  ll_kid_lang_v2, ll_kid_nav_v1, ll_exposures). Shared CONTENT (words, frames, audio,
  images, settings, admin) is NOT namespaced. On first run a default "Me" profile is
  created and legacy unnamespaced progress is copied into it (old keys kept one
  version). KidZone shows a profile picker before the language picker ONLY when >1
  profile. Management (add/rename/delete/switch) is in Parent Zone > Settings >
  Children. Save effects are guarded by `profileHydrated` so the initial empty state
  can't clobber a profile before its load runs; `switchProfile` persists the id
  before flipping state so the load effect resolves the right keys.
- **P6 Errors & English rescue.** The sawtooth buzzer is gone — wrong answers play a
  soft two-note descending sine (`playNeutralSound`). On a wrong answer:
  neutral → speak English gloss (en-GB) → replay the CORRECT target-language word →
  re-present the SAME question (never advances). Last sound is always Yoruba/Gungbe.
  A 4s safety timer guarantees the retry even if speech never fires onend. Parent
  setting `settings.englishRescue` (default true) disables it. Correct answers can
  play a recorded praise phrase: reserved `Praise` category (`PRAISE_CATEGORY`),
  excluded from all learning activities, `praiseWords` passed to QuizMode.
- **P4 Target-language TTS fallback.** `handleAudioPlay` no longer gates speech on
  english. Order: human recording (local → cloud) always wins; then for YORUBA only:
  cached TTS clip (`ttsc_yoruba_<id>` — deliberately NOT matching the `_yoruba$`
  upload regex, so TTS never uploads as a human recording) → a device yo/yo-NG voice
  → configured `settings.yorubaTtsUrl` (fetched+cached, `{text}` placeholder or
  appended) → default-voice speech of the Yoruba text. GUNGBE is NEVER synthesised
  (silence beats a wrong-language voice; Health Check lists what needs recording).
  KidZone `wordsWithAudio` now includes all Yoruba words with text (TTS can speak
  them); Gungbe still needs a real recording.
- **P5 Quiz difficulty ramp.** `ll_exposures:<profileId>` counts presentations
  (bumped in `gen()`). Distractors: <4 exposures → 1 (2 choices); 4–9 → 2; 10+ → 3
  (4 choices, capped). A struggling word (missed > 2) drops back to 1 distractor.
  Weighted selection in `gen()` unchanged. Options grid: always `grid-cols-2`; with
  3 tiles the third is centred on its own row (v2.13.1), so tiles stay large.
- **P3 Real illustrations.** New `imageRef` word field ('' = use icon emoji). Image
  bytes are a ~512px compressed data URI (`compressImageDataUri`) stored in IndexedDB
  (`img_<id>`, same store as audio) and mirrored to Firestore `image_clips/<key>` +
  `ll_config/images` index (same base64-in-Firestore pattern as audio — NO Firebase
  Storage). `WordVisual` resolves imageRef → icon → 🖼️ placeholder (local, then
  cloud fetch + cache), used in FlashCards, ListenRepeat, QuizMode, and the Parent
  word rows. Per-word 📷 upload + ✕img remove in the Words list; bulk import matches
  filenames to words by id then English gloss. **Requires the updated firestore.rules
  (image_clips + ll_config/images) or images won't sync.**

---

## Sentence-frame filler GIFs AND VIDEOS

Filler animations are static files in the GitHub GIFs/ folder, referenced by file name on filler.imageUrl. Both GIFs/images and videos are supported in the SAME field and folder; the type is detected by file extension.

- Data field: filler.imageUrl holds just a file name, e.g. "Dance.gif" or "Wave.webm".
- Resolver: GIF_BASE = 'https://ssseyon.github.io/Gungbe-Yor/GIFs/'. gifUrl(name) builds the full URL, trims a trailing dot, strips leading slashes; a full http... value passes through unchanged.
- isVideoName(name): true for .webm, .mp4, .m4v, .mov -> rendered as <video>. Everything else -> <img>.
- isCompleteMedia(name): true only when the name ends in a known extension (gif/png/jpg/jpeg/webp/webm/mp4/m4v/mov). Admin previews are gated on this so they do NOT fire a fetch on every keystroke while typing (that produced 404 noise like S.mp4, Sl.mp4). Until complete, the preview shows "Keep typing the file name...".
- Child-facing PhrasePlay: video plays full 16:9 (no crop), autoPlay loop muted playsInline, keyed on baseId so it restarts when you move to another phrase and loops until then. GIFs keep the fixed 340px box.
- Admin previews (new filler, edit filler, list row): show a small looping muted <video> for video files so you can tell videos from GIFs.
- Video must be muted: mobile browsers only allow autoplay+loop when muted. Phrase audio comes from recordings, so this is fine.
- Workflow: upload the GIF/video to the GIFs/ folder via GitHub web UI FIRST, then type its EXACT file name in the app. Case-sensitive; spaces must match exactly (a space becomes %20 and 404s if the file name differs).
- Offline/caching: sw.js cache-first rule for /Gungbe-Yor/GIFs/ matches by PATH, so it already covers videos too. Videos fetched with a Range header return 206 and are NOT cached (rule caches only status 200); small clips usually return 200 and cache fine, very large clips re-fetch.

Data hygiene: watch for malformed saved names (doubled extensions like "Sleeping.mp4.mp4", trailing dots, or space mismatches). These are not auto-rewritten (guessing could point at the wrong file). Fix them in Parent Zone > Phrases; the corrected name then syncs live.

---

## Parent dashboard: Health Check (admin)

HealthCheck component, mounted in Settings after LibraryStats, admin-gated. Scans IndexedDB audio keys + frames/words props and lists: words missing Yoruba audio (<id>_yoruba), words missing Gungbe audio (<id>_gungbe), phrase blanks missing recordings (sf_<frameId>_<fillerId>_<lang>), and orphaned filler-image entries. Rescan button re-runs. "Clean up" button (admin only) calls cleanupOrphanSfimg.

---

## Orphaned sfimg_ cleanup

Legacy: filler images used to be embedded in IndexedDB keyed sfimg_<frameId>_<fillerId>. The model moved to GitHub files, so those entries are dead weight that inflate exports. cleanupOrphanSfimg(frames) deletes sfimg_ keys with no matching frame/filler; countOrphanSfimg(frames) counts them without deleting (used by Health Check). Triggered on demand via the Health Check Clean up button.

---

## In-app dialogs (no native alert/confirm)

Module-scoped appAlert(msg) and appConfirm(msg, opts) return Promises and drive a single <AppDialog/> modal (mounted in App after <Background/>). appConfirm supports { danger, confirmLabel }. Destructive actions (delete phrase, reset all) use danger styling. There are ZERO native alert()/confirm() calls left; do not reintroduce them.

---

## Key components

App (root), Landing, ParentManager (Words/Phrases/Stories/Stats/Settings), PhraseManager (authoring; Words/Phrases visible to all, add/edit/delete gated by isAdmin), HealthCheck (admin, in Settings), AppDialog (modal), PhrasePlay (Kid Zone Say a Sentence), KidZone, FlashCards (swipe), ListenRepeat (swipe), QuizMode, StoryShelf/StoryViewer/StudioBuilder/StudioReader, StickerBook, VoiceRecorder, Background, LibraryStats.

---

## PhrasePlay (Say a Sentence) behaviour

- Categories first: anchor phrases (frames) as a list with a count badge. Tap to open its deck.
- Shuffle: the chosen frame's fillers are shuffled (Fisher-Yates, fresh seed each open).
- Flashcard: one card at a time. Animation on top (video full 16:9, or GIF at 340px), target-language sentence large, English below, recorded-audio button at the bottom.
- Tap the card: reads the ENGLISH sentence aloud via speechSynthesis (speakEnglish, en-GB).
- Auto-read on navigation: a useEffect keyed on the current card plays the recorded sentence when one exists, otherwise reads the English. Fires on category open, Next, Prev, swipe.
- Navigation: Prev/Next buttons AND left/right swipe. Header Back steps to the category list first, then exits.

---

## localStorage keys

littleLinguistWords_v3 (word array), littleLinguistTheme (persists the boy/girl theme choice made on Landing or Settings > Theme), ll_words_version, ll_audio_hashes, ll_frames_v1 (frames incl. filler.imageUrl file names), ll_cloud_audio_keys (cached set of audio keys that exist in the cloud, for offline playback fallback), ll_pending_clips (audio key -> time recorded, for recordings made here and not yet confirmed online; replaced ll_cloud_clip_hashes in v2.13.3), ll_cloud_words_hash (hash of the last words payload published, so "Publish all words" can report already-up-to-date), ll_archive_v1 (deleted words/phrases/fillers awaiting restore or permanent deletion, see Archive section below), ll_video_progress_v1, ll_studio_draft_v1, ll_admin_ok, ll_outbox_v1, ll_my_suggestions, ll_clip_versions, ll_contributor_name, ll_last_backup, ll_today (see the v2.14.0 section).

Profiles (v2.13.0): ll_profiles_v1 (array of {id,displayName,avatar,createdAt}), ll_active_profile_v1 (active profile id). Per-child progress keys are NAMESPACED as `<base>:<profileId>` via nsKey() — PROFILE_NS_KEYS = ll_stats, ll_stickers, ll_missed_words, ll_kid_lang_v2, ll_kid_nav_v1, ll_exposures. (These six no longer exist unnamespaced except as one-version migration fallbacks.) settings.yorubaTtsUrl and settings.englishRescue live in ll_settings.

---

## IndexedDB (v5)

audio_files (string key; Blobs for audio, data-URI strings for images/filler images), stories (id keyPath), videos (id keyPath). Audio keys: <wordId>_<lang> and sf_<frameId>_<fillerId>_<lang>. Image keys (v2.13.0): img_<wordId> (word illustrations) and ttsc_yoruba_<wordId> (cached Yoruba TTS audio — note this key deliberately does NOT end in _yoruba so the audio-upload regex never treats it as a human recording). Legacy sfimg_<frameId>_<fillerId> keys may still exist; clean via Health Check.

Restore / fetchAndApplyPack: restores words, frames, audio. Audio via batchSaveAudio (single transaction). Unchanged audio skipped by hash.

---

## Firestore collections

ll_config (doc 'frames' — phrase frames; doc 'words' — live word list; doc 'audio' — flat index of audio_clips keys; doc 'images' — flat index of image_clips keys (v2.13.0); all live-synced via onSnapshot), audio_clips (one doc per recording, base64), image_clips (one doc per word illustration img_<wordId>, compressed data URI ~512px; v2.13.0), video_links, story_links, story_chunks. Storage: videos/ prefix (Firebase Storage — CURRENTLY DOWN, billing account closed/402; videos fail on uncached devices until billing is re-enabled or videos are rehosted to GitHub Pages like the GIFs folder).

---

## Update banner

One bar, for a new app version. Reload clears this app's own caches and service worker, then reloads.

---

## Service worker (sw.js, cache little-linguist-v18)

Library files: stored copy first. Own files: network first, stored copy after 4s or when offline, saved without the query so ?t= does not pile up. GIFs/: whole file fetched and stored, byte ranges cut from it. videos/: straight from the network. Responses are cloned BEFORE they are handed to the page (the v17 bug that stopped anything being saved after install).

---

## Hard rules (never violate)

1. Never restore mode/view/lang from localStorage during initial useState. Start at 'landing'.
2. Every React hook above all conditional returns.
3. Firebase init lazy (db assigned once at module load in a try/catch; helpers guard on `if (!db) return`).
4. (Retired: the export version file is gone.)
5. Babel pinned at @babel/standalone@7.24.7, classic JSX runtime.
6. Never self-host libraries as separate files (Firebase compat needs gstatic).
7. Tailwind is inlined and purged, so a class that is not in the sheet fails SILENTLY. v2.13.1 added a second block, `<style id="tw-topup">`, with the ~130 classes the app used but the sheet lacked (including flex-wrap, space-y-3, teal/amber/rose colours). Any new class must exist in one of the two blocks: if not, add it to tw-topup. Check new screens by eye at phone width.
8. No nested template literals in JSX; no em dashes in JSX comments.
9. Icon names must exist in the icons map: Award BarChart Check Download Edit FileJson Home KidBoy KidGirl Mic Palette Play Plus RotateCcw Save Search Settings Square Trash2 Upload Volume2 X.
10. Mandatory Babel validation before every delivery (real @babel/standalone@7.24.7, classic runtime) -> PARSE OK.
11. Never truncate the file.
12. All patches as str_replace or Python string replacement.
13. Always bump app.json to match APP_VERSION.
14. GIF/video file names are case-sensitive and must match the file in the GIFs/ folder exactly (spaces included).
15. Version is shown from `v{APP_VERSION}` in BOTH footers. Never reintroduce a hard-coded version string.
16. frames sync depends on sanitiseFrames — keep it in step with the frame/filler shape; never write raw frames to Firestore.
17. No native alert/confirm — use appAlert/appConfirm.
18. Never save a whole word or phrase list from a useEffect or an edit. All edits go through submitChange as small ops.
19. Audio is on Firestore (audio_clips), NOT Firebase Storage (billing closed). Keep it that way unless billing is re-enabled. sanitiseWords must stay in step with the word shape, like sanitiseFrames.
20. Same rule for phrases. mergeRemoteFrames replaces the local list, then lays the outbox on top, and ignores an empty cloud list.
21. "Upload new audio" must never overwrite an online clip just because the local copy differs. It sends only clips that are not online, or that are in ll_pending_clips (recorded here) and not older than the online one. See fsSendClip.
22. A new WORD field must be added to BOTH sanitiseWords AND survive mergeRemoteWords (which now calls sanitiseWords(remote) — keep it that way; never reintroduce an inline field list there). The words listener fires on every snapshot, so a field the merge drops is reverted within a tick even though the write "worked". Same principle for frames/sanitiseFrames/mergeRemoteFrames.
23. Per-child progress keys go through nsKey() (namespaced by ll_active_profile_v1). Never write ll_stats/ll_stickers/ll_missed_words/ll_kid_lang_v2/ll_kid_nav_v1/ll_exposures unnamespaced. Shared content (words/frames/audio/images/settings/admin) is NEVER namespaced. The per-profile save effects must stay guarded by profileHydrated.
24. Gungbe is NEVER synthesised. Yoruba only by a real Yoruba voice or the configured voice URL. Recordings always win. TTS caches under ttsc_yoruba_<id>, which must never match the _yoruba$ upload regex.
25. Word images: image_clips + ll_config/images need the updated firestore.rules. imageRef must stay in sanitiseWords. TTS/image cache keys must never be uploaded as human recordings.
26. A device that has never connected must not publish its starter list: whole-list publishing happens only when the online list is empty, and checks canPushList.
27. Audio availability (v2.13.2): a clip counts as available if it is stored on the device OR, when online, in cloudAudioKeys (playAudio fetches it on tap). Never decide from IndexedDB alone: that hid all but two Gungbe categories. The background prefetch must not be cancelled when cloudAudioKeys changes, because the live index arrives moments after every launch.

---

## Deploy checklist

1. Validate: real Babel transform -> PARSE OK
2. Confirm file ends with </body>
3. Confirm line count plausible (~5900+)
4. If the rules changed: publish them in the Firebase console first
5. New GIFs/ or videos/ files go up before the app refers to them (names are case sensitive)
6. Push index.html, app.json and sw.js together to main
7. Close and reopen the app on each device, or tap Reload in the bar

---

## Responses style (Seyon)

British English, no em dashes, avoid "straightforward". Lead with the answer; concise (mobile). Confidence level on every answer; sources when stating facts; actual UTC+1 time (via time tool, never estimated) on the last line.

## v2.19.0 (live 2026-12-22)
Adult side made visual: picture cards, conversations with the person standing in the place, weekly tracker. Waiting for 13 pictures (Latest/Art/GEMINI_PROMPTS.md); older pictures stand in until then.

## v2.20.0 (live 2026-12-23)
Adult side: no pictures, icons and type only; conversations as a chat; new Words tab (all words by category, search, flashcards, quiz, saved words). Cache v26.

## v2.21.0 (live 2026-12-23)
Word recorder in Parent Zone > Words. One word at a time by language and category; played straight back; saved only on Keep. Component BWordRecorder. Cache v27.

## v2.22.0 (live 2026-12-23)
Phrases use the same recorder as words (BRecorder). "Fix spelling" on a pattern phrase changes only its last part. Cache v28.

## v2.23.0 (live 2026-12-24)

Update 2026-12-24: shoes.jpeg and titi-socks.jpeg are in Latest/Art and cut into art/ (5 files, must be in the commit). Objects are now sized by their own file height; end questions take the wrong answer from a different place. All pages checked in Yoruba and Gungbe. Anything below about waiting for art is done.
Story Titi's Shoes, with pages where the child taps places to search. Hidden until titi-socks and obj-shoes pictures are in art/. Cache v29.

## v2.24.0 (live 2026-12-24)
All spoken English goes through enSpeak, which picks the best voice on the device (voice.txt in the build sources) and tries the next one if it fails. Settings > Preferences > English voice shows the choice. Cache v30.

## v2.25.0 (live 2026-12-25)
English lines play voice/<name>.mp3 when the file exists, otherwise the device voice. The build fills in the list from the voice/ folder. Clips are made with Latest/Voice/make-voice-eleven.mjs (ElevenLabs, voice Jessica). Use only one style folder, clips-jessica-a or clips-jessica-b; do not add the Fola test clips. The owner says ElevenLabs allows this use; keep that written reply. Cache v31.

## v2.26.0 (live 2026-12-25): Words for today, adult side
Button on Today, under the session card. Five new words: a list to hear (AFiveList), say each one (AFiveSay), then hear and choose the meaning (AMean). Everyday words first (A_FIRST, by word id), then A_THEN by category. Only recorded words.
A word is learnt after being right on two different days. Words met but not learnt come back at the start of the next session (5, or 10 with no new words when 10 or more are waiting). Learnt words pass to Quick review. Beginners (level "New to it") see and hear a new word before saying it.
Saved in ll_adult_v1 under five[lang] = { day, last, rec: { id: { n: days right, d: last day } } }, only at the end of a session. Cache v32.

## v2.27.0: Listen and repeat (LIVE 2026-12-25, 4d4186c)

- Adult side, Today tab. AListenSet chooses words, minutes and gap (saved under listen in ll_adult_v1); AListen plays.
- Understands some: English, gap, recording twice. New to it: recording, English, gap, recording.
- One Audio element started inside the Start tap; gaps are silent WAV sound, not timers, so phones let it carry on. Keep it that way.
- Screen kept awake while playing; lock-screen buttons via mediaSession. Real phones not tested yet.
- Never changes learnt; one minute of listening marks the day as practised.
- clipUrl(wordId, lang) in the main app is now the one way to fetch a recording (taps use it too).

## v2.28.0: Recordings tab (LIVE 2026-12-26, fe0a015)
- Settings has a Recordings tab for words and phrases: search, language, Recorded / Missing / Newest / To redo, topic, and "Check them all" (plays one after another; marks kept in `ll_rec_redo`, passed ones in `ll_rec_ok`, this device only).
- One page per word (`RPage`): play, record, trim, put back, delete, fix spelling. Nothing is saved until "Use the new one". It replaces the Y and G pills in Words and the record buttons in Phrases, which saved over a recording at once.
- Trimmed clips are saved as WAV (24 kHz, 12 kHz if over 13 s, to stay under the 950,000 character limit). Untrimmed ones keep their original format.
- Every admin change keeps the previous recording as `<key>__old` on that device only. Left out of backups.
- Delete: `fsDeleteAudioClip` removes the key from `ll_config/audio` and writes `gone.<key>`; other devices drop their copy when they see it (`dropDeletedClips`). Devices still on an older version ignore `gone`.

## v2.29.0: Titi's Saturday and storytelling in the language (real pictures in, pushed 2026-12-27, commit d7b0880)
- New story `titi_saturday`, 10 pages, hidden until its 10 pictures are in `art/` (see `needs`). Prompts: Latest/Art/GEMINI_PROMPTS_saturday.md (5 images).
- A story page can have `tell`, the storyteller's line as a phrase id. When every page's line is written and recorded in a language, the story shows an English / Yoruba (or Gungbe) switch, remembered in `ll_story_own`. Touching the line plays it, then the English.
- The lines are in `V_TOLD`. An admin adds them from a card in the Recordings tab (phrase ids `sat01` to `sat10`, topic `story`). Yoruba is a draft for a fluent speaker; Gungbe is blank.
- The 10 English lines have ElevenLabs clips from v2.29.1 on.

## v2.29.1: Jessica reads Titi's Saturday (pushed 2026-12-30, commit 103d3f6)
- 10 clips added to voice/ (420 in all). Cache v36.
- `.env` in this folder holds an ElevenLabs key and is git-ignored. Never commit it. Make clips with: node --env-file=.env "../Latest/Voice/make-voice-eleven.mjs" all A
