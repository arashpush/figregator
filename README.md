# Figregator

**Figregator** (Figma + Aggregator) is a lightweight native macOS app & web workspace that brings all your Figma accounts, teams, projects, drafts, and local `.fig` backups together in one searchable hub — and launches any file directly in the Figma Mac app with a single click.

## Features

- **Multi-Account Support:** Connect multiple personal and work Figma accounts via Personal Access Tokens (PAT) or OAuth 2.0.
- **Smart Link Auto-Detection:** Paste any Figma Team, Project, or File/Draft URL with `+ Add Link` and Figregator automatically detects which connected account owns it.
- **Auto-Discover Window:** Built-in isolated browser scanner to import Teams, Projects, and Drafts from your logged-in Figma dashboard.
- **Colored Cross-Account Folders:** Group files from different accounts and local `.fig` backups into custom named & colored folders.
- **Local `.fig` Manager:** Watch Mac folders for `.fig` files (`File → Save local copy...`) and launch them in Figma.app or reveal them in Finder.
- **Instant Search (`⌘K`) & One-Click Launch:** Filter by account, project, or folder, copy Figma links, and open files directly in the Figma desktop app.

## Run Locally

```bash
npm install
npm start
```

## Build Native macOS App (`Figregator.app`)

```bash
chmod +x macos/build-app.sh
./macos/build-app.sh
open -a /Applications/Figregator.app
```
