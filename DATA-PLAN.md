# Data Plan

No external data sources at runtime: the artifact is populated by user input and its own actions. Keyword metrics remain labeled sample data in the UI.

Title rules provenance (2026-12-13 edit): the user's Notion page "✨ [통합 지침서 v2] AI 티 없는 블로그 글쓰기 마스터 가이드 (공용)" — https://app.notion.com/p/435d6a040a3c81738dbbe6849176b3ab?pvs=204 — rule 11 and section 2 (제목과 썸네일): body copy stays plain, but titles must not be plain; main search term first, with curiosity (difference, question) or a core benefit (real figure, tip, condition) visible at a glance; no clickbait beyond the body. Applied to all 504 authored titles (84 keywords × Naver 3 + Google 3) and the tone/custom-keyword title templates in `client/src/data.ts`. Numbers in titles come only from the sample data already in the artifact (dates, 3% surcharge) or structural promises (세 가지).

Merge provenance (2026-12-13 edit): the user supplied 피크리's prototype files
`~/workspace/user/files/app.py` and `~/workspace/user/files/index.html`
(keyword-studio-source.zip). Adopted its structure: 8 categories, 4 tones,
4 index levels, domain auto-detection dictionary, English slug generation
(word map + romaja fallback), CPC estimation ranges, weekly plan, and plan
gating (Free / 베이직 9,900원 / 프로 19,900원, yearly 99,000/199,000원).
Naver autocomplete live calls were NOT adopted: direct calls carry terms risk,
so related keywords are labeled samples generated from search intent.
Title middle rule applied to all 504 authored titles: hook only where a
deadline, amount, or loss is a real fact; otherwise short and natural;
뭘까/세 가지/놓치면 repeats removed; experience-style titles only when the
user marks direct experience.
