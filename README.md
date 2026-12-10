# shiki-code-blocks

Claude Code 가 만드는 단일 HTML 문서의 코드 블록을 생성 시점에 Shiki 로 색칠하는 스킬이다. 줄번호, 복사 버튼, 줄 강조, diff(추가/삭제) 표시를 지원하고 CSS 와 스크립트를 모두 파일 안에 넣기 때문에 인터넷 없이 열린다.

A Claude Code skill that highlights code blocks in a standalone HTML document at build time with Shiki. Line numbers, copy button, highlighted lines and diff lines, all inlined, so the file works offline.

## 설치 / Install

```
~/.claude/skills/shiki-code-blocks/   # 이 폴더를 여기에 둔다 / put this folder here
npm install                           # 폴더 안에서 한 번 / once, inside the folder
```

Node 20 이상이 필요하다. / Requires Node 20+.

## 사용 / Usage

HTML 에 원본 블록을 쓰고 스크립트를 돌린다. / Write source blocks, then run the script.

```html
<script type="text/plain" data-lang="csharp" data-title="Foo.cs" data-hl="2">
var total = xs.First(); // [!code --]
var total = xs.FirstOrDefault(); // [!code ++]
</script>
```

```
node scripts/highlight.mjs report.html --strict
```

표기 규약 전체는 [SKILL.md](SKILL.md) 에 있다. `npm run example` 은 examples/sample.html 을 변환해 examples/sample.out.html 을 만든다.

The full notation is in [SKILL.md](SKILL.md). `npm run example` converts examples/sample.html into examples/sample.out.html.

## 구성 / Layout

| 경로 / Path | 내용 / What |
|---|---|
| SKILL.md | 발동 조건과 절차 / trigger and procedure |
| scripts/highlight.mjs | 블록 치환, CSS·JS 인라인, 외부 참조 검사 / replace blocks, inline assets, check external references |
| assets/code.css | 줄번호, 줄 강조, diff, 헤더 스타일 / styles |
| assets/copy.js | 복사 버튼 / copy button |
| examples/sample.html | 기능별 샘플 / one sample per feature |

## License

MIT. 결과 HTML 에는 JetBrains Mono(SIL Open Font License 1.1)의 라틴 서브셋이 들어간다. `--no-font` 로 뺄 수 있다.

MIT. Output files embed a Latin subset of JetBrains Mono (SIL Open Font License 1.1); pass `--no-font` to leave it out.
