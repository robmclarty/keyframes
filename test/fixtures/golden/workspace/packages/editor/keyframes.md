# Editor

## Intent

Save edits locally before handing them to [sync/C1 (ordered)].

## Decisions

- **D1 (diff)**: Record each edit as a patch.
  - because: Most edits change one line.
