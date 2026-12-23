# 가져다 쓴 것

## youtube-agent-skill (MIT License, Copyright (c) Jake Schincariol)

https://github.com/Jakeschincariol/youtube-agent-skill

`public/lint.js` 의 제목 점검(`lintTitle`)과 첫 문장 점수(`scoreHook`)는 이 저장소의
`skills/yt-package/title.py`, `skills/yt-script/hookscore.py` 의 규칙과 점수 계산식을 한국어에 맞게 옮긴 것이다.
영어 낱말 목록, 길이 기준, 후킹 공식 패턴은 한국어용으로 새로 정했다.
`public/brief.js` 의 장면표 순서와 `public/cue.js` 의 AI 안내문은 `yt-script`, `yt-shorts`, `yt-seo` 스킬의 원칙을 따른다.

MIT 라이선스 전문: https://github.com/Jakeschincariol/youtube-agent-skill/blob/main/LICENSE

## GenRank.com 데이터

순위, 질문, 인용 출처는 GenRank.com API v2 에서 읽는다. 이용 조건: https://www.genrank.com/terms#data-license
