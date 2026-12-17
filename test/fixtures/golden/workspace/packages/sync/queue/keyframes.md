# Queue

## Intent

Stage changes for [D1 (batches)].

## Constraints

- **C1 (fifo)**: Deliver the oldest change first.
  - held-by: file:send.test.ts, file:retry.test.ts (new)

## Scenarios

- **S1 (replay)**: Pending changes survive a restart.
  - held-by: review

## Taste

- **T1 (quiet)**: Show a short status line.
