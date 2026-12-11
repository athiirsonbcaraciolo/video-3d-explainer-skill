# Timing sheet template

The timing sheet is the contract: shot changes follow word times, never
the reverse. Word times come from a real word-level transcript of the
narration — never estimated, never hand-typed.

| Beat | Start | End | Narration (verbatim) | Keyword | Keyword word time | Shot |
|---|---|---|---|---|---|---|
| 1 | 0.0 | 3.0 | "…" | HOOK WORD | 0.8 | establishing |
| 2 | 3.0 | 10.0 | "…" | … | … | approach |
| … | | | | | | |

## Rules
- [ ] Keyword pop time = transcript word start (`wordStart()`), not a
      hand-typed second
- [ ] Nothing a keyword names is visible before its word
- [ ] Subtitles audited verbatim against the script (build fails on
      mismatch)
- [ ] One idea per beat; ~19 spoken words per scene is a good ceiling
- [ ] Pattern interrupt every 3–5 s (angle, zoom, cut on action)
