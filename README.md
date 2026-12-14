# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/jackrichies/word-frequency-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/jackrichies/word-frequency-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

A Node.js program that finds the ten most frequent lowercase words in a
text file — exact counts, lexicographic tie-break, least CPU time wins.

**Bounty:** https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636

## How it works

- Reads the one case file in `/input/<id>.in`, writes `/output/<id>.out`.
- Scans raw bytes: input is only `a-z` plus whitespace, so one compare
  separates letters from separators and no string is allocated per word.
- Normal prose: words up to 12 letters pack into two 5-bit-per-letter
  integers (zero padded, so numeric order is lexicographic order);
  1–3 letter words index a direct array, 4–12 use an open-addressing
  hash table, longer words fall back to a `Map`.
- Very long words (sampled from the file head): a byte hash table with
  an avalanche-finalized hash and exact byte comparison on probe hits,
  so equal-hash words never merge.
- Selection keeps a sorted top ten and rejects by count first; words
  are decoded only for the final answer.
