# Third-party notices

## Superpowers

`skills/linear-brainstorming`, `skills/linear-writing-plans`,
`skills/linear-executing-plans`, `skills/linear-quick-fix`,
`skills/linear-tdd` and `agents/tdd-builder.md` (the last three restate
parts of the first three) are adapted from the `brainstorming`,
`writing-plans` and `executing-plans` skills in
[obra/superpowers](https://github.com/obra/superpowers) (commit `22f0b46`),
with parts of its `verification-before-completion`,
`test-driven-development`, `requesting-code-review` and
`finishing-a-development-branch` skills folded in. They are changed to
size work for Linear, to create issues, sub-issues and projects from the
plan, and to keep the record of the build in Linear. Superpowers is distributed under this licence:

MIT License

Copyright (c) 2025 Jesse Vincent

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Matt Pocock's skills

`skills/linear-code-review` and `agents/code-reviewer.md` are adapted
from `skills/engineering/code-review/SKILL.md` in
[mattpocock/skills](https://github.com/mattpocock/skills) (commit
`793bb19`): its two review axes, Standards and Spec, the rule that the
repo's own standards override the baseline, and its baseline of code
smells drawn from Martin Fowler's *Refactoring*. They are changed to
give each axis its own read-only sub-agent dispatched in parallel, to
add a correctness check that is shallow by default and full when asked,
to label each finding and sort it into fix now, offer or record only,
to fix the straightforward ones test first by way of `tdd-builder`, and
to keep the record of the review in Linear or a review doc. Matt
Pocock's skills are distributed under this licence:

MIT License

Copyright (c) 2026 Matt Pocock

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
