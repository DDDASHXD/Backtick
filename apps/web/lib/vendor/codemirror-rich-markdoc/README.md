# codemirror-rich-markdoc

Adapted from [segphault/codemirror-rich-markdoc](https://github.com/segphault/codemirror-rich-markdoc/tree/a20b5c7eec74f06f719efe78c0c67f295a8e4b6c) at `a20b5c7eec74f06f719efe78c0c67f295a8e4b6c`. The published `0.0.2` tarball has the source but omits its declared `dist/index.js` entry point. See `LICENSE`.

The local adapter accepts an existing CodeMirror language extension and a safe block renderer. It also fixes widget equality, selection overlap, and marker handling. Backtick's Markdown language, rendering and styles live in `lib/rich-markdown.ts` and `app/globals.css`.
