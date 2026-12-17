# Provider fault injection: guest chat

Reproduce: `node --require tsx/cjs scripts/audit-provider-faults.cjs`. 10 one-POST scenarios and one inbound limiter sequence passed. 24 simulated SDK generation invocations; zero network calls and database connections. This is separate from the guest functional totals.

Each provider case sends the single English guest message “Hello, could you help me choose tonight?” through the actual Next POST handler and reads the stream to EOF. It uses one authentic Georgian House dish, a mocked SDK stream, mocked catalog/cache services, and no credentials. Cold and warm refer to the handler's cache lookup result. Faults are injected at the SDK boundary, not by an actual network server: 429/503 are status-bearing exceptions, timeout throws immediately (also tested mid-stream). The 22 s request timeout, abort signal and retryOptions.attempts=1 are checked, not real elapsed timeout enforcement or SDK internal HTTP behavior. Times below measure only in-process work. No live reliability, billing or timeout-duration claims.

## What one user message can trigger
- A cold Lite call followed by one timeout, 503 or 429: two generation attempts if the first fallback succeeds; three if the same error persists. All three statuses follow the same fallback chain.
- With a cached primary, a 503 can recover on the same model without cache. Persistent 429 produces four SDK invocations: cached Lite, uncached Lite, Flash, then fallback Flash. This test observes retry count, not provider charges.
- The HTTP response is 200 SSE even on exhausted provider failures, ending in an error event. If the primary emitted partial text before timing out, that text is visible as a delta; only the terminal result replaces it with the recovered answer. Fallback prose is not streamed twice.

## 1. Healthy control
One POST; 1 generation attempt(s); terminal success; 24.16 ms. In order:
1. gemini-3.5-flash-lite, uncached → ok

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"text":"Lobio in a Clay Pot is a warm Georgian bean dish."}

data: {"result":"Lobio in a Clay Pot is a warm Georgian bean dish.","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":[],"lastSubjectDishId":null,"activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"other"},"meta":{"path":"gemini","duration_ms":15,"route":"lite","model":"gemini-3.5-flash-lite","cached":false,"attempts":1,"maxOutputTokens":1024}}
```

## 2. timeout: next model recovers
One POST; 2 generation attempt(s); terminal success; 4.15 ms. In order:
1. gemini-3.5-flash-lite, uncached → timeout
2. gemini-3.6-flash, uncached → ok

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"result":"Lobio in a Clay Pot is a warm Georgian bean dish.","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":[],"lastSubjectDishId":null,"activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"other"},"meta":{"path":"gemini","duration_ms":3,"route":"lite","model":"gemini-3.6-flash","cached":false,"attempts":2,"maxOutputTokens":1024}}
```

## 3. timeout: all models fail
One POST; 3 generation attempt(s); terminal guest error; 1.51 ms. In order:
1. gemini-3.5-flash-lite, uncached → timeout
2. gemini-3.6-flash, uncached → timeout
3. gemini-3.8-flash, uncached → timeout

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"error":"Failed to generate AI response"}
```

## 4. 503: next model recovers
One POST; 2 generation attempt(s); terminal success; 1.59 ms. In order:
1. gemini-3.5-flash-lite, uncached → 503
2. gemini-3.6-flash, uncached → ok

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"result":"Lobio in a Clay Pot is a warm Georgian bean dish.","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":[],"lastSubjectDishId":null,"activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"other"},"meta":{"path":"gemini","duration_ms":1,"route":"lite","model":"gemini-3.6-flash","cached":false,"attempts":2,"maxOutputTokens":1024}}
```

## 5. 503: all models fail
One POST; 3 generation attempt(s); terminal guest error; 1.48 ms. In order:
1. gemini-3.5-flash-lite, uncached → 503
2. gemini-3.6-flash, uncached → 503
3. gemini-3.8-flash, uncached → 503

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"error":"Failed to generate AI response"}
```

## 6. 429: next model recovers
One POST; 2 generation attempt(s); terminal success; 1.36 ms. In order:
1. gemini-3.5-flash-lite, uncached → 429
2. gemini-3.6-flash, uncached → ok

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"result":"Lobio in a Clay Pot is a warm Georgian bean dish.","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":[],"lastSubjectDishId":null,"activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"other"},"meta":{"path":"gemini","duration_ms":1,"route":"lite","model":"gemini-3.6-flash","cached":false,"attempts":2,"maxOutputTokens":1024}}
```

## 7. 429: all models fail
One POST; 3 generation attempt(s); terminal guest error; 1.21 ms. In order:
1. gemini-3.5-flash-lite, uncached → 429
2. gemini-3.6-flash, uncached → 429
3. gemini-3.8-flash, uncached → 429

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"error":"Failed to generate AI response"}
```

## 8. Timeout after partial streamed text, next model recovers
One POST; 2 generation attempt(s); terminal success; 1.35 ms. In order:
1. gemini-3.5-flash-lite, uncached → partial-timeout
2. gemini-3.6-flash, uncached → ok

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"text":"Let me check the menu"}

data: {"result":"Lobio in a Clay Pot is a warm Georgian bean dish.","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":[],"lastSubjectDishId":null,"activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"other"},"meta":{"path":"gemini","duration_ms":1,"route":"lite","model":"gemini-3.6-flash","cached":false,"attempts":2,"maxOutputTokens":1024}}
```

## 9. Warm cache: 503, same-model uncached retry recovers
One POST; 2 generation attempt(s); terminal success; 2.67 ms. In order:
1. gemini-3.5-flash-lite, cached → 503
2. gemini-3.5-flash-lite, uncached → ok

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"result":"Lobio in a Clay Pot is a warm Georgian bean dish.","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":[],"lastSubjectDishId":null,"activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"other"},"meta":{"path":"gemini","duration_ms":2,"route":"lite","model":"gemini-3.5-flash-lite","cached":true,"attempts":2,"maxOutputTokens":1024}}
```

## 10. Warm cache: persistent 429 exhausts all attempts
One POST; 4 generation attempt(s); terminal guest error; 2.11 ms. In order:
1. gemini-3.5-flash-lite, cached → 429
2. gemini-3.5-flash-lite, uncached → 429
3. gemini-3.6-flash, uncached → 429
4. gemini-3.8-flash, uncached → 429

Exact SSE (development diagnostics enabled):
```text
: connected

data: {"error":"Failed to generate AI response"}
```

## Inbound app limiter (distinct from provider 429)
Same restaurant, same simulated client, same named price prompt. First 12 POSTs returned HTTP 200/local_fact. POST 13: HTTP 429 JSON (not SSE), Retry-After: 60, exact body: `{"error":"Too many requests. Try again shortly."}`. No SDK invocation for any of the 14 requests. Advancing the test clock by 60,001 ms reopened the bucket. POST 14, HTTP 200 exact stream:
```text
: connected

data: {"text":"Lobio in a Clay Pot is ₾15.00, or ₾16.50 including the 10% service fee.\nDISH_IDS: 73aa2470-4a31-4e1f-b6bb-3a4674907b85"}

data: {"result":"Lobio in a Clay Pot is ₾15.00, or ₾16.50 including the 10% service fee.\nDISH_IDS: 73aa2470-4a31-4e1f-b6bb-3a4674907b85","done":true,"availableIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"conversationState":{"lastReturnedDishIds":["73aa2470-4a31-4e1f-b6bb-3a4674907b85"],"lastSubjectDishId":"73aa2470-4a31-4e1f-b6bb-3a4674907b85","activeAllergens":[],"activeDiet":"none","activeMaxPrice":null,"activePartySize":null,"lastIntent":"fact"},"meta":{"path":"local_fact","duration_ms":0,"route":"lite","model":null,"cached":false}}
```
