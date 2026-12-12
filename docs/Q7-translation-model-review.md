# Q7 · 번역 모델 점검과 새 모델 조사

> **상태:** 완료 · **결정: 현재 모델(Gemini 3.1 Flash-Lite) 유지** (2026-12-11, 근거는 8절)
> **다시 볼 시점:** 3.1 Flash-Lite 종료(빨라야 2027-05-07) 전, 또는 번역 품질에 불만이 생겼을 때
> **작성:** 2026-12-11 (가격과 속도는 이 날짜 기준)

## 1. 결론

1. **비용은 모델을 고르는 기준이 되지 못한다.** 월 200건을 번역해도 조사한 모든 모델이 추론을 적게 쓰면 월 $0.25 미만이다. 품질과 속도로 골라야 한다.
2. **기본 모델(3.1 Flash-Lite)은 아직 쓸 만하다.** 급히 바꿀 이유는 없다. 가장 이른 종료일은 2027-05-07이다.
3. **"고품질" 옵션은 손봐야 한다.** 코드가 부르는 `gemini-3.5-flash`는 이미 `gemini-3.6-flash`로 자동 연결된다. 추론 수준을 지정하지 않아 기본값 medium으로 돌고, 그만큼 느리고 비싸질 수 있다.
4. **가장 유력한 교체 후보는 GPT-6 Luna(추론 끔)다.** 한→영 공개 벤치마크 1위이고, 현재 모델보다 싸고, 첫 응답도 빠르게 측정됐다. 다만 채점 모델이 같은 OpenAI 제품이라, 이 앱의 문장으로 확인한 뒤 결정한다.

## 2. 현재 상태

| 화면 이름 | 코드가 부르는 모델 | 실제 상태 |
|---|---|---|
| Gemini 3.1 Flash Lite (기본) | `gemini-3.1-flash-lite` | 정식 제공 중. 권장 대체 모델은 3.5 Flash-Lite |
| Gemini 3.5 Flash (고품질) | `gemini-3.5-flash` | 요청이 3.6 Flash로 자동 연결됨 |

**사용량**
- 개인용 앱으로 월 200건 미만이다. 비용은 월 200건으로 넉넉히 계산한다.
- 한 건은 보통 한국어 60자, 영어 100자 안팎의 짧은 메시지다.
- 고품질 모델은 최근 거의 쓰지 않는다.
- 번역에 걸린 시간은 기록하지 않아 **이 앱의 실제 속도는 알 수 없다.**

## 3. 후보 비교

비용은 한 건을 입력 약 315토큰, 출력 약 23토큰으로 추정했고 추론 토큰은 뺐다. 첫 응답은 Artificial Analysis의 최근 5일 평균으로, 추론 시간을 포함한다. 시험 조건이 이 앱과 달라 상대 비교로만 쓴다.

| 모델 | 100만 토큰당 입력/출력 | 월 200건 | 첫 응답 | 추론 설정 |
|---|---|---:|---:|---|
| **Gemini 3.1 Flash-Lite (현재)** | $0.25 / $1.50 | $0.02 | 3.7초 | 기본 minimal |
| Gemini 3.5 Flash-Lite | $0.30 / $2.50 | $0.03 | 4.8초 | 기본 minimal |
| Gemini 3.6 Flash | $0.75 / $3.75 ¹ | $0.06 | 자료 없음 | 기본 medium, minimal 가능 |
| Gemini 3.8 Flash | $0.75 / $3.75 ¹ | $0.06 | 5.4초 (low) | minimal 불가 |
| Gemini 4 Hydrogen | $1.50 / $7.50 | $0.13 | 5.8초 (low) | 끌 수 없음 |
| **GPT-6 Luna** | $0.10 / $0.50 | **$0.01** | **1.5초** (끔) | 끌 수 있음 |
| GPT-6.1 Terra | $1 / $5 | $0.09 | 2.9초 (끔) | 끌 수 있음 |
| Claude Haiku 5.5 | $0.10 / $0.50 | $0.01 | 5.8초 (low), 끔은 자료 없음 | 끌 수 있음 |
| Claude Sonnet 5.5 | $2 / $10 | $0.17 | 2.7초 (low) | 사전 추론만 끌 수 있음 |

¹ 2026-12-31까지의 가격. 2027-01-01부터 $1.50 / $7.50으로 두 배가 된다.

## 4. 한→영 번역 품질 근거

가장 가까운 자료는 [한국어 대화 번역 벤치마크](https://github.com/kapitalismho/korean-llm-context-translation-benchmark)다. 한국어 대화 216문장을 번역하고 AI가 오류를 채점한다. **점수는 벌점이라 낮을수록 좋다.** 아래는 영어 번역 점수다.

| 2026년 4월 (채점: Gemini 3.1 Pro) | 벌점 | 2026년 12월 (채점: GPT-6 Astra) | 벌점 |
|---|---:|---|---:|
| Gemini 3 Flash | 0.41 | **GPT-6 Luna** | **0.20** |
| **Gemini 3.1 Flash-Lite (현재)** | **0.49** | DeepSeek V4.1 Flash | 0.47 |
| Gemma 4 26B | 0.54 | Gemma 4 26B | 0.47 |
| DeepSeek V4 Flash | 0.87 | Claude Haiku 5.5 (추론 끔) | 0.97 |
| DeepL | 4.62 | DeepL | 3.86 |

**읽을 때 주의할 점**
- 두 실험은 채점 모델과 프롬프트가 달라 점수를 직접 비교할 수 없다. 두 실험에 모두 나온 Gemma 4 26B와 비교하면, 현재 모델은 조금 나은 정도이고 Luna는 벌점이 절반 이하다.
- 두 번 모두 **채점 모델과 같은 회사 제품이 1위**였다. 자사 모델에 후했을 가능성이 있다.
- 개발자 Slack 문장이 아니라 일상 대화다.
- Gemini 3.5 Flash-Lite, 3.6/3.8 Flash, 4 Hydrogen, GPT-6.1 Terra, Claude Sonnet 5.5의 한→영 점수는 찾지 못했다.

**보조 근거:** 사람이 평가한 [WMT26](https://aclanthology.org/2026.wmt-main.48.pdf)의 영→한 부문에서는 Gemini 3.1 Pro(83.5)가 공동 1위, GPT-5.5(80.9)가 그 뒤였고 Google 번역은 63.5였다. 방향과 모델이 달라 "두 계열 모두 한국어에 강하다" 정도로만 참고한다.

## 5. 후보별 판단

| 후보 | 판단 | 이유 |
|---|---|---|
| GPT-6 Luna | **우선 테스트** | 품질, 속도, 비용 근거가 모두 좋음. OpenAI 연동 코드가 새로 필요 |
| Gemini 3.5 Flash-Lite | **테스트** | 모델 이름만 바꾸면 되는 공식 후속 모델. 조금 비싸고 공개 측정에서는 더 느림 |
| Gemini 3.6 Flash (minimal) | **테스트** | "고품질" 옵션 후보. 지금도 실제로 호출되는 모델 |
| Claude Haiku 5.5 | 보류 | Luna와 같은 값인데 벤치마크 점수가 낮음 |
| Gemini 3.8 Flash, 4 Hydrogen | 제외 | 추론을 끌 수 없어 짧은 문장에는 느림 |
| GPT-6.1 Terra, Claude Sonnet 5.5 | 보류 | 짧은 Slack 문장에서 나을 것이라는 근거가 없음 |
| DeepL | 제외 | 벤치마크에서 큰 차이로 뒤지고 스타일과 예시 지정이 어려움 |

## 6. 제안하는 진행 순서

1. **비교 테스트:** 개발자 Slack 문장 30~40개를 네 모델(현재, Luna, 3.5 Flash-Lite, 3.6 Flash minimal)로 번역한다. 이 앱의 실제 프롬프트를 쓰고 첫 응답과 전체 시간도 잰다. 모델 이름을 가린 채 사용자가 고른다.
   - 실행: `.dev.vars`에 `GEMINI_API_KEY`와 `OPENAI_API_KEY`를 넣고 `npm run eval:models`. 끝나면 `scripts/model-eval/results/blind.html`을 브라우저로 연다.
   - 예문은 `scripts/model-eval/sentences.json`에 있다. 새로 만든 문장이며 실제 업무 기록이 아니다.
2. **결정 기준:** Luna가 현재 모델보다 확실히 자주 선택되고 더 느리지 않으면 기본 모델로 도입한다. 차이가 없으면 현재 모델을 유지한다.
3. **결과와 관계없이 할 일**
   - 고품질 옵션의 모델 이름과 추론 수준을 명시하거나, 쓰지 않으면 제거한다.
   - 번역 시간을 기록해 실제 속도를 볼 수 있게 한다.
   - 화면 하단의 "Powered by Gemini 1.5 Flash" 문구를 고친다.

**도입 시 주의:** Google은 Gemini 3 계열에서 `temperature` 조정을 권하지 않는다. 최신 모델은 이 값을 무시한다는 외부 자료도 있어, 스타일별 온도 설정이 효과가 없을 수 있다.

## 7. 데이터 보호

Gemini API **무료 등급은 입력 내용을 Google 제품 개선에 쓰고**, 유료 등급은 쓰지 않는다. 현재 키의 등급은 코드로 알 수 없으니 Google AI Studio에서 확인한다. OpenAI를 도입하면 데이터를 받는 회사가 하나 늘어나므로 회사 정책도 확인한다. OpenAI의 데이터 사용 정책은 이번에 조사하지 않았다.

## 8. 비교 테스트 결과 (2026-12-11)

예문 36개를 네 모델로 번역하고, 모델 이름을 가린 채 Claude Opus 5.5 에이전트 둘(xhigh)이 따로 채점했다. 5점 만점이며 두 채점자의 평균이다.

| 모델 | 평균 | 캐주얼 업무용 (24) | 매우 캐주얼 (12) | 현재 모델 대비 | 수정 필요 ¹ | 첫 글자 / 전체 (중앙값) |
|---|---:|---:|---:|---|---|---:|
| GPT-6 Luna (추론 끔) | **4.64** | **4.75** | 4.42 | 18승 10패 8무 | 없음 | 0.27 / 0.44초 |
| Gemini 3.1 Flash-Lite (현재) | 4.40 | 4.38 | 4.46 | 기준 | 12번 | 0.49 / 0.54초 |
| Gemini 3.5 Flash-Lite | 4.27 | 4.16 | **4.50** | 9승 20패 7무 | 28번, 15번 ² | 0.42 / 0.45초 |
| Gemini 3.6 Flash (minimal) | 4.15 | 4.15 | 4.17 | 10승 21패 5무 | 28번, 15번 ² | 0.36 / 0.45초 |

¹ 12번은 "오후 반차"에서 오후를 빠뜨림. 28번은 영어 문장에 "ㅠㅠ"를 그대로 남김.
² 15번은 주어가 생략된 문장이라 한 채점자만 수정이 필요하다고 봤다.

- **Luna가 가장 좋았지만 현재 모델과의 차이는 통계적으로 확실하지 않다** (부호 검정 p = 0.19). 6절의 도입 기준인 "확실히 자주 선택됨"에는 못 미친다.
- 다른 두 Gemini 모델은 현재 모델보다 나은 점을 보이지 못했다. 고품질 옵션이 연결되는 3.6 Flash가 가장 낮았다(테스트는 minimal, 앱은 기본값 medium).
- 한계: 두 채점자가 같은 모델이라 점수가 비슷한 것이 정확하다는 증거는 아니다. 예문도 Claude가 만들었고, 번역과 시간은 한 번씩만 쟀다.

## 출처

- Gemini: [가격](https://aistudio.google.com/docs/pricing) · [종료 일정](https://aistudio.google.com/docs/deprecations) · [추론 설정](https://aistudio.google.com/docs/thinking) · [temperature 안내](https://ai.google.dev/gemini-api/docs/interactions/whats-new-gemini-3.5)
- OpenAI: [가격](https://developers.openai.com/api/docs/pricing) · [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)
- Anthropic: [가격](https://platform.claude.com/docs/en/about-claude/pricing) · [Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview)
- 속도: [Artificial Analysis](https://artificialanalysis.ai/leaderboards/models)
- 품질: [2026년 4월 결과](https://github.com/kapitalismho/korean-llm-context-translation-benchmark/tree/HEAD/experiments/2026-04-gemini-context-v2-archived) · [2026년 12월 결과](https://github.com/kapitalismho/korean-llm-context-translation-benchmark/blob/HEAD/docs/results.md) · [WMT26](https://aclanthology.org/2026.wmt-main.48.pdf)
