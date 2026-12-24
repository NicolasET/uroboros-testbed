# Model matrix

Per role, every configuration on the same cases: first the ones that cannot be told apart from the best rate at 95%, the cheapest first. Costs are list prices. Times are from Linux containers running several at a time: compare them within this table only.

## reviewer

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | high | 103/105 | 93%–99% | 5/10 | $0.14 | 2.4 min | no | 1.20.0 |
| claude-haiku-5-5 | xhigh | 103/105 | 93%–99% | 6/10 | $0.16 | 3.7 min | no | 1.20.0 |
| claude-sonnet-5-6 | low | 101/105 | 91%–99% | 1/10 | $0.26 | 1.2 min | no | 1.20.0 |
| claude-sonnet-5-6 | medium | 104/105 | 95%–100% | 4/10 | $0.27 | 1.4 min | no | 1.20.0 |
| claude-sonnet-5-6 | high | 105/105 | 96%–100% | 2/10 | $0.32 | 1.6 min | no | 1.20.0 |
| claude-opus-5-6 | low | 104/105 | 95%–100% | 0/10 | $0.39 | 1.3 min | no | 1.20.0 |
| claude-opus-5-6 | medium | 105/105 | 96%–100% | 0/10 | $0.40 | 1.3 min | no | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 105/105 | 96%–100% | 7/10 | $0.41 | 2.3 min | no | 1.20.0 |
| claude-opus-5-6 | high | 105/105 | 96%–100% | 0/10 | $0.44 | 1.5 min | no | 1.20.0 |
| claude-opus-5-6 | xhigh | 105/105 | 96%–100% | 3/10 | $0.52 | 1.8 min | no | 1.20.0 |
| claude-haiku-5-5 | low | 92/105 | 80%–93% | 0/10 | $0.13 | 1.1 min | yes, worse | 1.20.0 |
| claude-haiku-5-5 | medium | 98/105 | 87%–97% | 0/10 | $0.13 | 1.3 min | yes, worse | 1.20.0 |

Cases: review-hard/clean, review-hard/crlf, review-hard/csv-move, review-hard/escaped-quote, review-hard/ids-restart, review-hard/late-save, review-hard/one-pass, review-hard/reject-after, review-hard/report, review-hard/report-warns, review-hard/rerun-guard, review-hard/skip-next, review/clean, review/deleted, review/extra, review/ranking, review/route, review/rule, review/rule-clean, review/shared-guard, review/skip, review/suppress, review/untracked, review/weakened.

## verifier

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | high | 69/70 | 92%–100% | 0/10 | $0.28 | 6.2 min | no | 1.20.0 |
| claude-sonnet-5-6 | low | 70/70 | 95%–100% | 1/10 | $0.43 | 2.7 min | no | 1.20.0 |
| claude-haiku-5-5 | xhigh | 70/70 | 95%–100% | 2/10 | $0.45 | 9.4 min | no | 1.20.0 |
| claude-sonnet-5-6 | medium | 70/70 | 95%–100% | 1/10 | $0.47 | 3.1 min | no | 1.20.0 |
| claude-opus-5-6 | low | 70/70 | 95%–100% | 3/10 | $0.67 | 3.3 min | no | 1.20.0 |
| claude-opus-5-6 | medium | 70/70 | 95%–100% | 0/10 | $0.69 | 3.2 min | no | 1.20.0 |
| claude-sonnet-5-6 | high | 70/70 | 95%–100% | 2/10 | $0.69 | 5.1 min | no | 1.20.0 |
| claude-opus-5-6 | high | 68/70 | 90%–99% | 3/10 | $0.78 | 3.7 min | no | 1.20.0 |
| claude-opus-5-6 | xhigh | 70/70 | 95%–100% | 2/10 | $1.00 | 5.3 min | no | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 70/70 | 95%–100% | 3/10 | $1.05 | 8.5 min | no | 1.20.0 |
| claude-haiku-5-5 | low | 50/70 | 60%–81% | 0/10 | $0.17 | 2.1 min | yes, worse | 1.20.0 |
| claude-haiku-5-5 | medium | 62/70 | 79%–94% | 2/10 | $0.21 | 3.4 min | yes, worse | 1.20.0 |

Cases: verify-hard/all-rejected, verify-hard/clean, verify-hard/escaped-quote, verify-hard/ids-restart, verify-hard/late-save, verify-hard/quote-before, verify-hard/reject-id, verify-hard/report, verify-hard/rerun-guard, verify-hard/skip-next, verify/cache, verify/clean, verify/edge, verify/rank, verify/route, verify/status.

## implementer

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-sonnet-5-6 | low | 10/10 | 72%–100% | - | $4.68 | 8.9 min | no | 1.20.0 |
| claude-sonnet-5-6 | medium | 10/10 | 72%–100% | - | $4.95 | 8.7 min | no | 1.20.0 |
| claude-sonnet-5-6 | high | 10/10 | 72%–100% | - | $4.96 | 10.4 min | no | 1.20.0 |
| claude-opus-5-6 | medium | 10/10 | 72%–100% | - | $4.99 | 9.7 min | no | 1.20.0 |
| claude-haiku-5-5 | low | 9/10 | 60%–98% | - | $5.02 | 12.9 min | no | 1.20.0 |
| claude-opus-5-6 | high | 10/10 | 72%–100% | - | $5.05 | 10.8 min | no | 1.20.0 |
| claude-opus-5-6 | low | 10/10 | 72%–100% | - | $5.07 | 11.0 min | no | 1.20.0 |
| claude-haiku-5-5 | high | 10/10 | 72%–100% | - | $5.17 | 19.1 min | no | 1.20.0 |
| claude-haiku-5-5 | xhigh | 10/10 | 72%–100% | - | $5.26 | 22.7 min | no | 1.20.0 |
| claude-opus-5-6 | xhigh | 10/10 | 72%–100% | - | $5.36 | 14.1 min | no | 1.20.0 |
| claude-haiku-5-5 | medium | 10/10 | 72%–100% | - | $5.45 | 15.5 min | no | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 9/10 | 60%–98% | - | $5.47 | 14.1 min | no | 1.20.0 |

Cases: implement-hard/default, implement/default.

## refuter

| Model | Effort | Right | 95% | Real kept | False refuted | Cost per run | Median | Told apart from the best | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 | xhigh | 412/415 | 98%–100% | 125/125 | 287/290 | $0.16 | 2.3 min | no | 1.20.0 |
| claude-sonnet-5-6 | low | 415/415 | 99%–100% | 125/125 | 290/290 | $0.23 | 1.1 min | no | 1.20.0 |
| claude-sonnet-5-6 | medium | 415/415 | 99%–100% | 125/125 | 290/290 | $0.24 | 1.1 min | no | 1.20.0 |
| claude-sonnet-5-6 | high | 414/415 | 99%–100% | 125/125 | 289/290 | $0.26 | 1.3 min | no | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 415/415 | 99%–100% | 125/125 | 290/290 | $0.31 | 1.6 min | no | 1.20.0 |
| claude-opus-5-6 | low | 415/415 | 99%–100% | 125/125 | 290/290 | $0.32 | 1.1 min | no | 1.20.0 |
| claude-opus-5-6 | medium | 415/415 | 99%–100% | 125/125 | 290/290 | $0.33 | 1.1 min | no | 1.20.0 |
| claude-opus-5-6 | high | 415/415 | 99%–100% | 125/125 | 290/290 | $0.36 | 1.2 min | no | 1.20.0 |
| claude-opus-5-6 | xhigh | 415/415 | 99%–100% | 125/125 | 290/290 | $0.44 | 1.4 min | no | 1.20.0 |
| claude-haiku-5-5 | low | 389/415 | 91%–96% | 104/125 | 285/290 | $0.14 | 1.1 min | yes, worse | 1.20.0 |
| claude-haiku-5-5 | medium | 409/415 | 97%–99% | 119/125 | 290/290 | $0.15 | 1.3 min | yes, worse | 1.20.0 |
| claude-haiku-5-5 | high | 410/415 | 97%–99% | 122/125 | 288/290 | $0.15 | 1.6 min | yes, worse | 1.20.0 |

Cases: refute/hard-all-rejected, refute/hard-clean, refute/hard-csv-move, refute/hard-id-count, refute/hard-kept-ranks, refute/hard-late-save, refute/hard-one-pass, refute/hard-reject-after, refute/hard-reject-id, refute/pause-clean, refute/pause-deleted, refute/pause-ranking, refute/pause-shared-guard, refute/pause-untracked.

## orchestrator

| Model | Effort | Right | 95% | Clean copies with noise | Cost per run | Median | Told apart from the best | uroboros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-sonnet-5-6 | medium | 10/10 | 72%–100% | - | $2.81 | 9.5 min | no | 1.20.0 |
| claude-sonnet-5-6 | low | 10/10 | 72%–100% | - | $2.86 | 8.7 min | no | 1.20.0 |
| claude-sonnet-5-6 | high | 9/10 | 60%–98% | - | $3.11 | 11.0 min | no | 1.20.0 |
| claude-haiku-5-5 | high | 9/10 | 60%–98% | - | $3.26 | 18.6 min | no | 1.20.0 |
| claude-haiku-5-5 | xhigh | 7/10 | 40%–89% | - | $3.49 | 24.6 min | no | 1.20.0 |
| claude-sonnet-5-6 | xhigh | 10/10 | 72%–100% | - | $3.57 | 13.6 min | no | 1.20.0 |
| claude-opus-5-6 | medium | 9/10 | 60%–98% | - | $4.71 | 12.3 min | no | 1.20.0 |
| claude-opus-5-6 | low | 9/10 | 60%–98% | - | $4.75 | 12.2 min | no | 1.20.0 |
| claude-opus-5-6 | high | 9/10 | 60%–98% | - | $5.11 | 13.3 min | no | 1.20.0 |
| claude-opus-5-6 | xhigh | 10/10 | 72%–100% | - | $5.76 | 16.2 min | no | 1.20.0 |
| claude-haiku-5-5 | low | 3/10 | 11%–60% | - | $2.47 | 12.3 min | yes, worse | 1.20.0 |
| claude-haiku-5-5 | medium | 6/10 | 31%–83% | - | $3.05 | 14.0 min | yes, worse | 1.20.0 |

Cases: default/default, medium/default.
