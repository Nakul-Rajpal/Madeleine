# 🏝️ Paper Island

A cute little app for reading research papers, taking notes on them, and mapping how they connect over the years.

It runs on your own computer. Your PDFs and notes are saved as normal files in a folder, not in the cloud.

**What you can do**

- Add your own PDFs (drag them in, or pick them from your computer).
- Read the paper on the left and take notes on the right.
- Sort notes into zones: **Main Idea**, **Key Finding**, **Gap**, **Important Background**, **Method** and **Question**. You can rename them or add your own.
- Select text in the PDF to save it as a highlighted note.
- See every paper on a map shaped like a neural network: one layer of papers per year, from your earliest paper up to 2027.
- Make **trails** (groups) that connect papers from year to year, and draw **links** between any two papers.
- Export all your notes as Markdown.

---

## 1. Install Node.js (one time)

You need **Node.js 20.19 or newer**. Version 22 is recommended.

- Download it from [nodejs.org](https://nodejs.org) (pick the "LTS" version) and install it.
- To check that it worked, open a terminal and run:

  ```bash
  node -v
  ```

  You should see something like `v22.x.x`.

## 2. Download the app (one time)

```bash
git clone https://github.com/Nakul-Rajpal/Research-Paper-Documentor.git
cd Research-Paper-Documentor
npm install
```

No git? On the GitHub page, click **Code → Download ZIP**, unzip it, then open a terminal in that folder and run `npm install`.

## 3. Start it

```bash
npm start
```

Then open **http://localhost:3737** in your browser.

To stop the app, go back to the terminal and press `Ctrl + C`. Next time, just run `npm start` again from the same folder.

---

## How to use it

1. **Add a paper.** Click **Add paper**, or drag PDFs anywhere onto the map. The app guesses the title, authors and year. Check them, then click **Add**.
2. **Read and take notes.** Click a paper on the map to open it.
   - Select text in the PDF, then pick a zone to save it as a note. The text stays highlighted in that zone's colour.
   - Or click **Add** next to any zone to write a note. Notes support Markdown (`**bold**`, `- lists`, links).
   - Fill in the **TL;DR** at the top with your one-line summary.
   - Use **Zones** or **Page order** to arrange notes, and the coloured chips to show or hide zones.
3. **Make trails.** In the **Trails** board on the left, type a name and click **Add**. Then click papers on the map to put them on that trail. Papers on the same trail get connected from one year to the next.
4. **Link two papers.** Pick **Link** in the bottom bar, then click a paper and then the paper it leads to. You can change "builds on" to another relation in that paper's **Connections** tab.
5. **Export.** **Export notes** on the map downloads all your notes as one Markdown file. Inside a paper, **Export .md** downloads just that paper's notes.

**Handy shortcuts**

| Key | What it does |
| --- | --- |
| `/` | Search papers on the map |
| `Esc` | Go back to the map, or cancel what you're doing |
| `Ctrl/⌘ + Enter` | Finish writing a note |
| Drag the background | Move around the map |
| Pinch, or `Ctrl/⌘` + scroll | Zoom the map |

In the bottom bar, the **sliders** button lets you change the year range, flip the years between left-to-right and top-to-bottom, and colour papers by trail or by reading status.

---

## Where your data is saved

Everything is in the `data` folder inside the app folder:

```
data/
├── library.json              ← your papers, trails, links and settings
├── papers/
│   └── 2017-attention-is-all-you-need-1a2b/
│       ├── paper.pdf         ← the PDF you added
│       ├── notes.json        ← your notes
│       └── notes.md          ← the same notes, readable in any text editor
└── .trash/                   ← removed papers go here, so nothing is lost by accident
```

- **Back up** by copying the `data` folder somewhere safe.
- **Moving to a new computer?** Copy the `data` folder into the app folder there.
- The `data` folder is never uploaded to GitHub (it's in `.gitignore`), so your PDFs and notes stay private.

**Keep your data somewhere else** (for example a Dropbox or iCloud folder):

```bash
DATA_DIR=~/Dropbox/paper-island npm start
```

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Port 3737 is already in use` | Use another port: `PORT=4000 npm start`, then open http://localhost:4000 |
| `npm install` fails | Update Node.js (step 1), then try again |
| The page says "Can't reach the island" | The app isn't running. Run `npm start` in the app folder |
| A PDF won't open | Open the paper's **Details** tab and click **Replace PDF** |

**On Windows**, set the options like this instead: `set PORT=4000 && npm start` (Command Prompt) or `$env:PORT=4000; npm start` (PowerShell).

---

## For tinkerers

- `npm start` runs the app with live reloading, so edits to the code show up immediately.
- `npm run build`, then `npm run serve`, runs a faster production build.
- Built with React, Vite, Express and pdf.js. Fonts are Fredoka and Nunito, and the icons are Lucide.
- The look is inspired by cheerful sports-resort game menus. No game assets are used.
