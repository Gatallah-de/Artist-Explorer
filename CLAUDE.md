# Working rules

- After opening a PR, don't wait for GitHub's tests. Report straight away and stop. Check
  the result once, right before merging, and don't merge if anything is red.
- For changes to texts, links or names only: no local browser tests and no Lighthouse. A
  build and a check of the changed links are enough. GitHub runs the rest anyway.
- Before opening a PR, run the deslop skill once on the changes of the branch. Behaviour must
  stay the same. Keep comments that explain why something is done.
