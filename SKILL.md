---
name: shiki-code-blocks
description: Syntax-highlight code blocks in a standalone HTML document at build time with Shiki, with line numbers, a copy button, highlighted lines and diff (added/removed) lines, all inlined so the file works offline. Use whenever you write an HTML report, code review, diff walkthrough or explainer that contains code blocks (C#, Markdown, CSV and any other Shiki language). Do not hand-write colored spans for code.
---

# shiki-code-blocks

Write plain source blocks in the HTML, then run one script. The script replaces each block with Shiki output and inlines the CSS and the copy script. The result is one HTML file with no external references.

## Procedure

1. Write the HTML as usual. For every code block, write a source block (below) instead of a styled `<pre>`. Never write color spans yourself.
2. After the file is on disk, run:

   ```
   node ~/.claude/skills/shiki-code-blocks/scripts/highlight.mjs <file.html> --strict
   ```

   It rewrites the file in place (`-o <out.html>` writes elsewhere). Re-running is safe: converted blocks are left alone and the CSS/JS are replaced, not duplicated.
3. Read the last line of the output. It reports the number of blocks converted and whether any external reference remains. With `--strict` the exit code is 1 when the page still loads something external (`<script src>`, `<link href>`, `<img src>`, `url()`, `@import` pointing at `http(s)://` or `//`). Ordinary `<a href>` links are allowed.
4. Only then open or deliver the file.

If `node_modules` is missing, run `npm install` once in the skill folder. Needs Node 20 or later.

## Source blocks

Two equivalent forms. Prefer the `<script>` form: the code goes in verbatim, with no HTML escaping.

```html
<script type="text/plain" data-lang="csharp" data-title="Foo.cs">
var xs = new List<int>();
if (a < b && c > d) return;
</script>

<pre data-lang="csharp">var xs = new List&lt;int&gt;();</pre>
```

In the `<pre>` form, escape `<`, `>` and `&`. In the `<script>` form, the only thing that cannot appear in the code is a literal `</script>`; use the `<pre>` form for that block.

| Attribute | Meaning |
|---|---|
| `data-lang` | Shiki language id or alias: `csharp`/`cs`, `markdown`/`md`, `csv`, `tsv`, `diff`, `json`, `sql`, ... Unknown ids fall back to plain text with a warning |
| `data-title` | Text for the header bar, usually the repo-relative file path |
| `data-start` | Number of the first line (default 1). Use the real line number when quoting part of a file |
| `data-hl` | Lines to highlight, e.g. `3-5,9` |
| `data-add`, `data-del` | Lines to mark as added / removed, same format |
| `data-nonum` | Hide line numbers |
| `data-diff` | The body is a unified diff; see below |
| `data-src`, `data-lines` | Read the code from a file (path relative to the HTML file), optionally only lines `10-30`. Language and title default from the file name, and numbering starts at the first quoted line |

Line numbers in `data-hl`, `data-add` and `data-del` are the numbers shown in the block, so they follow `data-start`.

## Marking lines

Three ways, pick whichever is least work for the block:

- **Trailing comment** (languages with comments): `// [!code ++]`, `// [!code --]`, `// [!code highlight]`. The comment is removed from the output. Use the comment syntax of the language (`# [!code ++]` in Python, `-- [!code ++]` in SQL).
- **Attributes** (`data-add`, `data-del`, `data-hl`): the only option for CSV, Markdown and other text without comments.
- **Unified diff** (`data-diff`): paste `git diff` output as the body and set `data-lang` to the language of the file, not `diff`. Lines starting with `+`/`-` are marked, the marker column is stripped, the code is highlighted in that language, and line numbers follow the `@@` headers (removed lines show the old number). File header lines are dropped. One block per file.

```html
<script type="text/plain" data-lang="csharp" data-diff data-title="Server/Foo/Bar.cs">
@@ -98,4 +98,5 @@ public class Bar
     public void Run()
     {
-        Old();
+        New();
+        Log();
     }
</script>
```

## What the output does

- Line numbers sit in a tinted gutter with a rule, like an editor, and stay in place when a long line is scrolled sideways. The row under the pointer is banded. Numbers and `+`/`-` markers are CSS generated content, so selecting or copying code never picks them up.
- The copy button copies the code as it is after the change: removed lines and `@@` headers are left out.
- Added/removed/highlighted lines differ by marker or edge bar as well as color.
- If the host page attaches its own copy button to every `<pre>`, the one inside these blocks is removed so there is a single button.
- Button label follows `<html lang>`: Korean for `ko`, English otherwise.

## Limits

- Light theme by default (`light-plus`, the VS Code light theme). `--theme <name>` switches to another Shiki theme (`github-light`, `one-light`, ...), but the gutter, diff and highlight colors in `assets/code.css` are tuned for light themes.
- JetBrains Mono (Latin subset, about 28 KB as a data URI) is embedded so the code looks the same on every machine. Hangul falls back to an installed font. Pass `--no-font` to skip the embed when file size matters.
- CSV is shown as colored text (one color per column), not as a table. Use a real `<table>` when the reader needs to compare cells.
- No side-by-side diff view.
- Inline `<code>` in running text is left untouched.
