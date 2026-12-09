# 🏝️ Madeleine

Madeleine is a simple application designed to help newcomers develop a better "breadth and depth" of specific research domains. Similar to connected papers, users upload papers of their choice, and link them (already seperated by year) to map out a domains growth. The application is self run, and all papers are stored on your computer.

![The map: papers sit in columns by year, and coloured trails connect them](docs/images/map.png)

## Start it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
git clone https://github.com/Nakul-Rajpal/Madeleine.git
cd Madeleine
npm install
npm start
```

Then open **http://localhost:3737**. Press `Ctrl + C` in the terminal to stop it.

## How to use it

**Add papers.** Click **Add paper**, or drop PDFs anywhere on the map. The title, authors and year are filled in for you.

![Adding two PDFs, with their titles, authors and years already filled in](docs/images/add-paper.png)

**Read and take notes.** Click a paper to open it. The PDF is on the left and your notes are on the right, sorted into zones like **Main Idea**, **Key Finding** and **Gap**.

![A paper open on the left, with highlighted text and notes on the right](docs/images/read-and-notes.png)

**Highlight.** Select text in the PDF and pick a zone. It's saved as a note and stays highlighted in that zone's colour.

![Selecting a sentence in the PDF and saving it as a Method note](docs/images/highlight.png)

**Make trails.** Name a trail in the **Trails** board, then click papers to add them. Papers on the same trail connect from year to year.

![Painting papers onto the Malleable UIs trail](docs/images/trails.png)

**Link papers.** Click **Link**, then a paper, then the paper it leads to. Change "builds on" in the paper's **Connections** tab.

![Drawing a link from one paper to another](docs/images/link.png)

**Export.** **Export notes** downloads all your notes as one Markdown file. Inside a paper, **Export .md** downloads just that paper's notes.

**More.** Press `/` to search, and `Esc` to go back. The sliders button in the bottom bar changes the year range, flips years to run top to bottom, or colours papers by reading status.

## Your data

Your PDFs and notes are saved in the `data` folder, with a readable `notes.md` for each paper. It is never uploaded to GitHub. Copy the folder to back it up.

If port 3737 is taken? Run `PORT=4000 npm start`.

<sub>Screenshots use real generative UI papers. The notes summarise each paper's own abstract.</sub>
