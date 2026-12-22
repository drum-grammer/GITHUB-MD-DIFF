# Unreleased — changes since 1.7.1

1.7.1 goes to the Chrome Web Store (2026-12-11) ([notes](v1.7.1.md)). When the next version is submitted, its release notes (`pnpm release notes` → `docs/releases/vX.Y.Z.md`) start from this list; empty this file in the same pull request.

## Fixed

- A review thread on an item of a list that was added (or removed) as a whole now shows under that item. Before, it was pushed below the whole list, so on a long added list the thread could sit far from the line it is about. Items that are themselves marked added or removed inside a changed list still get the thread after the item, as before.
