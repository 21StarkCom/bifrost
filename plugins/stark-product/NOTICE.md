# Notice

stark-product comes from [Acumen](https://github.com/VGrss/Acumen) by Victor Gross, at commit `19c20a2` (2026-12-10).

Copyright 2026 Victor Gross. Licensed under the Apache License, Version 2.0. The license text is in [LICENSE](LICENSE), and it covers this folder.

What we changed:

- The product context and the product docs of a repo are in one folder, `.product/`, in place of `.acumen.md` and `.acumen/`. The folder also holds the roadmap, the increments and the reviews.
- The checker is TypeScript, `tools/product_docs.ts`, in place of `acumen.py`. The command `migrate` is new.
- `teach-acumen`, `product-thinking` and `critique-product` are named `teach`, `thinking` and `critique`. `feedback` and `update-acumen` are left out.
- `cheatsheet` is new text, and `catchup` treats the product context as a part of the repo.

Each file that comes from Acumen and is changed carries a line that says so.
