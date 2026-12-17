# Sync

## Intent

Apply changes from [editor/D1 (diff)] under [C1 (private)].

## Map

- **M1 (queue)**: Changes waiting for delivery.
  - paths: queue/

## Constraints

- **C1 (ordered)**: Send batches in order.
  - held-by: file:queue/send.test.ts#"in order"

## Decisions

- **D1 (batches)**: Batch at most ten edits.
  - because: The relay has limited memory.
  - held-by: file:queue/send.test.ts#"ten edits"
  - budget: words 250

## Questions

- **Q1 (encoding)**: How do we encode changes?
  - resolved-by: /D1
- **Q2 (limits)**: Should batches have a time limit?
  - asked: 2026-12-10
  - owner: Sync team
