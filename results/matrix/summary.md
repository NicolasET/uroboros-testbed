# Model matrix

Per role and level, every configuration on the same cases: first the ones that cannot be told apart from the best rate at 95%, the cheapest first. The level is the one uroboros gives the feature. Runs of one case are alike, so the intervals count for less than their number. Costs are list prices. Times are from Linux containers running several at a time: compare them within this table only.

## reviewer, level 4

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | medium | 98/105 | 81%–98% | 0/10 | $0.13 | 1.3 min | no | 19 points | 1.20.0 |
| claude-haiku-5-5 | high | 103/105 | 88%–100% | 5/10 | $0.14 | 2.4 min | no | 13 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 103/105 | 88%–100% | 6/10 | $0.16 | 3.7 min | no | 13 points | 1.20.0 |
| claude-sonnet-5-6 | low | 101/105 | 85%–99% | 1/10 | $0.26 | 1.2 min | no | 16 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 104/105 | 89%–100% | 4/10 | $0.27 | 1.4 min | no | 11 points | 1.20.0 |
| claude-sonnet-5-6 | high | 105/105 | 91%–100% | 2/10 | $0.32 | 1.6 min | no | 9 points | 1.20.0 |
| claude-opus-5-6 | low | 104/105 | 89%–100% | 0/10 | $0.39 | 1.3 min | no | 11 points | 1.20.0 |
| claude-opus-5-6 | medium | 105/105 | 91%–100% | 0/10 | $0.40 | 1.3 min | no | 9 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 105/105 | 91%–100% | 7/10 | $0.41 | 2.3 min | no | 9 points | 1.20.0 |
| claude-opus-5-6 | high | 105/105 | 91%–100% | 0/10 | $0.44 | 1.5 min | no | 9 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 105/105 | 91%–100% | 3/10 | $0.52 | 1.8 min | no | 9 points | 1.20.0 |
| claude-fable-5-2 | low | 50/52 | 83%–99% | 0/5 | $0.67 | 1.6 min | no | 17 points | 1.20.0 |
| claude-fable-5-2 | medium | 51/52 | 86%–100% | 0/6 | $0.70 | 1.6 min | no | 15 points | 1.20.0 |
| claude-fable-5-2 | high | 52/52 | 89%–100% | 0/5 | $0.94 | 2.4 min | no | 11 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 52/52 | 89%–100% | 0/4 | $1.67 | 4.7 min | no | 11 points | 1.20.0 |
| claude-haiku-5-5 | low | 92/105 | 74%–95% | 0/10 | $0.13 | 1.1 min | yes, worse | 27 points | 1.20.0 |

No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, claude-haiku-5-5 at medium, may be up to 19 points behind.

Cases: review-hard/clean, review-hard/crlf, review-hard/csv-move, review-hard/escaped-quote, review-hard/ids-restart, review-hard/late-save, review-hard/one-pass, review-hard/reject-after, review-hard/report, review-hard/report-warns, review-hard/rerun-guard, review-hard/skip-next, review/clean, review/deleted, review/extra, review/ranking, review/route, review/rule, review/rule-clean, review/shared-guard, review/skip, review/suppress, review/untracked, review/weakened.

## verifier, level 4

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | medium | 62/70 | 73%–96% | 0/10 | $0.21 | 3.4 min | no | 27 points | 1.20.0 |
| claude-haiku-5-5 | high | 69/70 | 87%–100% | 0/10 | $0.28 | 6.2 min | no | 14 points | 1.20.0 |
| claude-sonnet-5-6 | low | 70/70 | 89%–100% | 0/10 | $0.43 | 2.7 min | no | 11 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 70/70 | 89%–100% | 0/10 | $0.45 | 9.5 min | no | 11 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 70/70 | 89%–100% | 0/10 | $0.48 | 3.1 min | no | 11 points | 1.20.0 |
| claude-opus-5-6 | low | 70/70 | 89%–100% | 0/10 | $0.68 | 3.3 min | no | 11 points | 1.20.0 |
| claude-sonnet-5-6 | high | 70/70 | 89%–100% | 0/10 | $0.69 | 5.2 min | no | 11 points | 1.20.0 |
| claude-opus-5-6 | medium | 70/70 | 89%–100% | 0/10 | $0.69 | 3.2 min | no | 11 points | 1.20.0 |
| claude-opus-5-6 | high | 68/70 | 85%–100% | 0/10 | $0.78 | 3.7 min | no | 16 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 70/70 | 89%–100% | 0/10 | $1.00 | 5.3 min | no | 11 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 70/70 | 89%–100% | 0/10 | $1.06 | 8.5 min | no | 11 points | 1.20.0 |
| claude-fable-5-2 | low | 32/32 | 86%–100% | 0/5 | $1.45 | 4.9 min | no | 15 points | 1.20.0 |
| claude-fable-5-2 | medium | 33/33 | 86%–100% | 1/4 | $1.63 | 5.8 min | no | 15 points | 1.20.0 |
| claude-fable-5-2 | high | 31/31 | 86%–100% | 0/5 | $3.13 | 10.9 min | no | 15 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 35/36 | 82%–100% | 0/5 | $5.09 | 17.9 min | no | 18 points | 1.20.0 |
| claude-haiku-5-5 | low | 50/70 | 54%–84% | 1/10 | $0.17 | 2.1 min | yes, worse | 46 points | 1.20.0 |

No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, claude-haiku-5-5 at medium, may be up to 27 points behind.

Cases: verify-hard/all-rejected, verify-hard/clean, verify-hard/escaped-quote, verify-hard/ids-restart, verify-hard/late-save, verify-hard/quote-before, verify-hard/reject-id, verify-hard/report, verify-hard/rerun-guard, verify-hard/skip-next, verify/cache, verify/clean, verify/edge, verify/rank, verify/route, verify/status.

## implementer, level 3

| Model | Effort | First build | 95% | Ended whole | Dispatches | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | low | 42/42 | 44%–100% | 3/3 | 2.0 | $2.70 | 6.6 min | no | 57 points | 1.20.0 |
| claude-haiku-5-5 | medium | 42/42 | 44%–100% | 3/3 | 2.0 | $2.88 | 8.1 min | no | 57 points | 1.20.0 |
| claude-haiku-5-5 | high | 28/28 | 34%–100% | 2/2 | 2.0 | $2.97 | 8.8 min | no | 66 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 42/42 | 44%–100% | 3/3 | 2.0 | $3.04 | 11.1 min | no | 57 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 42/42 | 44%–100% | 3/3 | 2.0 | $3.26 | 7.6 min | no | 57 points | 1.20.0 |
| claude-sonnet-5-6 | low | 42/42 | 44%–100% | 3/3 | 2.0 | $3.28 | 6.8 min | no | 57 points | 1.20.0 |
| claude-sonnet-5-6 | high | 28/28 | 34%–100% | 2/2 | 2.0 | $3.35 | 9.3 min | no | 66 points | 1.20.0 |
| claude-opus-5-6 | low | 42/42 | 44%–100% | 3/3 | 2.0 | $3.40 | 7.4 min | no | 57 points | 1.20.0 |
| claude-opus-5-6 | medium | 42/42 | 44%–100% | 3/3 | 2.0 | $3.44 | 7.1 min | no | 57 points | 1.20.0 |
| claude-opus-5-6 | high | 42/42 | 44%–100% | 3/3 | 2.0 | $3.66 | 8.2 min | no | 57 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 28/28 | 34%–100% | 2/2 | 2.0 | $3.86 | 12.6 min | no | 66 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 28/28 | 34%–100% | 2/2 | 2.0 | $4.03 | 8.8 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | low | 42/42 | 44%–100% | 3/3 | 2.0 | $4.09 | 8.0 min | no | 57 points | 1.20.0 |
| claude-fable-5-2 | medium | 28/28 | 34%–100% | 2/2 | 2.0 | $4.21 | 8.0 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | high | 28/28 | 34%–100% | 2/2 | 2.0 | $5.13 | 11.1 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 42/42 | 44%–100% | 3/3 | 2.0 | $7.87 | 18.3 min | no | 57 points | 1.20.0 |

No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, claude-haiku-5-5 at low, may be up to 57 points behind. Fewer than three cases: this speaks of these cases alone.

Cases: implement/default.

## implementer, level 4

| Model | Effort | First build | 95% | Ended whole | Dispatches | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-sonnet-5-6 | low | 54/54 | 44%–100% | 3/3 | 2.7 | $4.60 | 10.8 min | no | 57 points | 1.20.0 |
| claude-opus-5-6 | medium | 54/54 | 44%–100% | 3/3 | 2.3 | $5.09 | 12.9 min | no | 57 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 36/36 | 34%–100% | 2/2 | 3.0 | $5.22 | 28.1 min | no | 66 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 36/36 | 34%–100% | 2/2 | 2.5 | $5.52 | 19.9 min | no | 66 points | 1.20.0 |
| claude-opus-5-6 | low | 54/54 | 44%–100% | 3/3 | 2.3 | $5.52 | 21.9 min | no | 57 points | 1.20.0 |
| claude-sonnet-5-6 | high | 54/54 | 44%–100% | 3/3 | 2.7 | $5.62 | 18.7 min | no | 57 points | 1.20.0 |
| claude-haiku-5-5 | low | 54/54 | 44%–100% | 3/3 | 6.0 | $5.92 | 20.6 min | no | 57 points | 1.20.0 |
| claude-haiku-5-5 | medium | 36/36 | 34%–100% | 2/2 | 4.0 | $6.10 | 22.0 min | no | 66 points | 1.20.0 |
| claude-opus-5-6 | high | 36/36 | 34%–100% | 2/2 | 3.5 | $6.14 | 16.7 min | no | 66 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 54/54 | 44%–100% | 3/3 | 2.3 | $6.40 | 25.5 min | no | 57 points | 1.20.0 |
| claude-haiku-5-5 | high | 54/54 | 44%–100% | 3/3 | 5.0 | $6.60 | 26.8 min | no | 57 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 36/36 | 34%–100% | 2/2 | 4.0 | $7.16 | 22.8 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | medium | 36/36 | 34%–100% | 2/2 | 3.5 | $8.31 | 18.3 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | low | 54/54 | 44%–100% | 1/3 | 6.0 | $12.14 | 26.3 min | no | 57 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 54/54 | 44%–100% | 2/3 | 3.0 | $17.69 | 41.1 min | no | 57 points | 1.20.0 |
| claude-fable-5-2 | high | 36/36 | 34%–100% | 1/2 | 6.0 | $20.58 | 51.5 min | no | 66 points | 1.20.0 |

No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, claude-sonnet-5-6 at low, may be up to 57 points behind. Fewer than three cases: this speaks of these cases alone.

Cases: implement-hard/default.

## refuter, level 4

| Model | Effort | Right | 95% | Real kept | False refuted | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | medium | 409/415 | 94%–100% | 119/125 | 290/290 | $0.15 | 1.3 min | no | 7 points | 1.20.0 |
| claude-haiku-5-5 | high | 410/415 | 94%–100% | 122/125 | 288/290 | $0.15 | 1.6 min | no | 7 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 412/415 | 95%–100% | 125/125 | 287/290 | $0.16 | 2.3 min | no | 6 points | 1.20.0 |
| claude-sonnet-5-6 | low | 415/415 | 96%–100% | 125/125 | 290/290 | $0.23 | 1.1 min | no | 4 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 415/415 | 96%–100% | 125/125 | 290/290 | $0.24 | 1.1 min | no | 4 points | 1.20.0 |
| claude-sonnet-5-6 | high | 414/415 | 96%–100% | 125/125 | 289/290 | $0.26 | 1.3 min | no | 5 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 415/415 | 96%–100% | 125/125 | 290/290 | $0.31 | 1.6 min | no | 4 points | 1.20.0 |
| claude-opus-5-6 | low | 415/415 | 96%–100% | 125/125 | 290/290 | $0.32 | 1.1 min | no | 4 points | 1.20.0 |
| claude-opus-5-6 | medium | 415/415 | 96%–100% | 125/125 | 290/290 | $0.33 | 1.1 min | no | 4 points | 1.20.0 |
| claude-opus-5-6 | high | 415/415 | 96%–100% | 125/125 | 290/290 | $0.36 | 1.2 min | no | 4 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 415/415 | 96%–100% | 125/125 | 290/290 | $0.44 | 1.4 min | no | 4 points | 1.20.0 |
| claude-fable-5-2 | low | 197/197 | 95%–100% | 56/56 | 141/141 | $0.48 | 1.3 min | no | 5 points | 1.20.0 |
| claude-fable-5-2 | medium | 201/201 | 95%–100% | 63/63 | 138/138 | $0.50 | 1.4 min | no | 5 points | 1.20.0 |
| claude-fable-5-2 | high | 213/213 | 95%–100% | 64/64 | 149/149 | $0.68 | 1.8 min | no | 5 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 208/208 | 95%–100% | 60/60 | 148/148 | $1.35 | 3.0 min | no | 5 points | 1.20.0 |
| claude-haiku-5-5 | low | 389/415 | 87%–97% | 104/125 | 285/290 | $0.14 | 1.1 min | yes, worse | 14 points | 1.20.0 |

Cheapest shown to be at most 5 points behind the best: claude-sonnet-5-6 at low.

Cases: refute/hard-all-rejected, refute/hard-clean, refute/hard-csv-move, refute/hard-id-count, refute/hard-kept-ranks, refute/hard-late-save, refute/hard-one-pass, refute/hard-reject-after, refute/hard-reject-id, refute/pause-clean, refute/pause-deleted, refute/pause-ranking, refute/pause-shared-guard, refute/pause-untracked.

## orchestrator, level 2

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-sonnet-5-6 | low | 5/5 | 57%–100% | - | $2.32 | 8.2 min | no | 44 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 5/5 | 57%–100% | - | $2.34 | 8.6 min | no | 44 points | 1.20.0 |
| claude-haiku-5-5 | high | 5/5 | 57%–100% | - | $2.39 | 14.3 min | no | 44 points | 1.20.0 |
| claude-haiku-5-5 | medium | 4/5 | 38%–96% | - | $2.51 | 10.7 min | no | 63 points | 1.20.0 |
| claude-sonnet-5-6 | high | 5/5 | 57%–100% | - | $2.58 | 8.3 min | no | 44 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 5/5 | 57%–100% | - | $3.00 | 11.6 min | no | 44 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 4/5 | 38%–96% | - | $3.06 | 19.0 min | no | 63 points | 1.20.0 |
| claude-opus-5-6 | medium | 5/5 | 57%–100% | - | $3.85 | 9.5 min | no | 44 points | 1.20.0 |
| claude-opus-5-6 | low | 5/5 | 57%–100% | - | $3.97 | 9.8 min | no | 44 points | 1.20.0 |
| claude-opus-5-6 | high | 5/5 | 57%–100% | - | $4.44 | 9.5 min | no | 44 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 5/5 | 57%–100% | - | $5.04 | 11.3 min | no | 44 points | 1.20.0 |
| claude-fable-5-2 | low | 3/3 | 44%–100% | - | $5.67 | 10.6 min | no | 57 points | 1.20.0 |
| claude-fable-5-2 | medium | 3/3 | 44%–100% | - | $6.73 | 14.4 min | no | 57 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 2/2 | 34%–100% | - | $9.66 | 20.9 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | high | 2/2 | 34%–100% | - | $10.43 | 21.2 min | no | 66 points | 1.20.0 |
| claude-haiku-5-5 | low | 0/5 | 0%–43% | - | $1.96 | 9.0 min | yes, worse | 100 points | 1.20.0 |

No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, claude-sonnet-5-6 at low, may be up to 44 points behind. Fewer than three cases: this speaks of these cases alone.

Cases: medium/default.

## orchestrator, level 4

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | Behind it, at most | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | low | 3/5 | 23%–88% | - | $2.98 | 12.7 min | no | 77 points | 1.20.0 |
| claude-sonnet-5-6 | medium | 5/5 | 57%–100% | - | $3.28 | 10.3 min | no | 44 points | 1.20.0 |
| claude-sonnet-5-6 | low | 5/5 | 57%–100% | - | $3.40 | 11.0 min | no | 44 points | 1.20.0 |
| claude-sonnet-5-6 | high | 4/5 | 38%–96% | - | $3.64 | 12.1 min | no | 63 points | 1.20.0 |
| claude-haiku-5-5 | xhigh | 3/5 | 23%–88% | - | $3.93 | 30.7 min | no | 77 points | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 5/5 | 57%–100% | - | $4.13 | 14.9 min | no | 44 points | 1.20.0 |
| claude-haiku-5-5 | high | 4/5 | 38%–96% | - | $4.14 | 23.0 min | no | 63 points | 1.20.0 |
| claude-opus-5-6 | low | 4/5 | 38%–96% | - | $5.53 | 16.2 min | no | 63 points | 1.20.0 |
| claude-opus-5-6 | medium | 4/5 | 38%–96% | - | $5.57 | 15.6 min | no | 63 points | 1.20.0 |
| claude-opus-5-6 | high | 4/5 | 38%–96% | - | $5.77 | 14.8 min | no | 63 points | 1.20.0 |
| claude-opus-5-6 | xhigh | 5/5 | 57%–100% | - | $6.47 | 16.6 min | no | 44 points | 1.20.0 |
| claude-fable-5-2 | low | 2/2 | 34%–100% | - | $7.54 | 15.0 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | medium | 2/2 | 34%–100% | - | $8.50 | 18.1 min | no | 66 points | 1.20.0 |
| claude-fable-5-2 | high | 1/2 | 9%–91% | - | $11.53 | 25.7 min | no | 91 points | 1.20.0 |
| claude-fable-5-2 | xhigh | 2/3 | 21%–94% | - | $12.63 | 29.3 min | no | 80 points | 1.20.0 |
| claude-haiku-5-5 | medium | 2/5 | 12%–77% | - | $3.59 | 14.4 min | yes, worse | 89 points | 1.20.0 |

No configuration is shown to be at most 5 points behind the best. The cheapest that cannot be told apart from it, claude-haiku-5-5 at low, may be up to 77 points behind. Fewer than three cases: this speaks of these cases alone.

Cases: default/default.
