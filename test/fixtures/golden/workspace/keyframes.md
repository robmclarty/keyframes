# Field journal

## Intent

Record notes offline and sync them across devices. See [sync/queue/C1 (fifo)].

## Map

- **M1 (sync)**: Send local edits to the relay.
  - paths: packages/sync/
- **M2 (editor)**: Edit notes.
  - paths: packages/editor/

## Principles

- **P1 (local-first)**: Keep a copy of every note on this device.

## Constraints

- **C1 (private)**: Never log a note.
  - held-by: file:packages/sync/privacy.test.ts#"redacts changes", review

## Decisions

- **D1 (format)**: Use UTF-8.
  - because: Every device can read it.
