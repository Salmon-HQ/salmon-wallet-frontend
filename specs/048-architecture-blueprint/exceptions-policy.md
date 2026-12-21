# Exceptions policy: 048 architecture blueprint

How a place that breaks a rule is classified while this feature is built. The owner agreed this policy on 2026-12-17. Every implementer and reviewer of this feature applies it; a case it does not settle goes to the owner.

## The three destinations

The first one that fits wins.

1. **Paid now (the default).** Paying is a move, a rename or an import rewrite, behaviour does not change, and the file has tests. The place is fixed and listed nowhere.
2. **Debt (`exceptions`).** Paying needs a change of logic, or the file has no test that covers it. The entry names the test to write first.
3. **Allowed by design (`allowed`).** The place breaks the rule and is right to. The implementer may classify it alone only under one of the six reasons below, and no other.

## The six reasons for `allowed`

| Reason                                                                                | Example in this repo                                                   |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| The framework dictates it                                                             | Expo Router's `_layout.tsx`, the extension's entrypoints               |
| It is the app's composition root (the one place that wires the app together at start) | the file that mounts the providers                                     |
| It is the platform edge                                                               | a `*.native.*` file that exists to be the only one touching the system |
| It is generated or third-party                                                        | the generated wordmark file                                            |
| It imports a type only                                                                | it names a type and runs nothing from the other folder                 |
| It is a closed list with a test of its own                                            | the analytics event list                                               |

For a pair of folders, "It imports a type only" means every import between the two folders, in both directions, is a type; the check enforces it, and a value import between them is a finding.

## Never decided by the implementer

These stay as debt and go to the owner, without exception:

- a screen that touches keys, the seed phrase, signing or storage;
- a network call outside the designated folders;
- anything that loosens the Powerup doors (Powerups neither sign nor store);
- any case that does not fit one of the six reasons cleanly.

## Two brakes

- **More than 5 `allowed` entries on one rule means the rule is badly stated.** The rule's definition is corrected instead of adding entries, and the owner is told.
- **Every `allowed` entry the implementer added goes in one table** in the final pull request into `staging`: file, rule, which of the six reasons, one line of explanation. The owner reads it in one pass; what the owner rejects goes back to debt.

## The label

The pull-request check stops a change that adds an entry to an exempting list until the `blueprint-exception` label is on it. On pull requests into the integration branch `feat/048-architecture-blueprint` the implementer adds the label, only for the cases above. On the final pull request into `staging` the owner adds it, with the table in view. The check also stops a change to how an existing rule judges, a removed rule, root or extension, a moved area, and a change to what the check runs (its script, `.github/workflows/pr-rules.yml`, the package files), because the check runs the pull request's own copy of them; the same label and the same owner decision let it through. While the label stays on, the check is skipped on every later push too, so the label goes on last, or the blueprint diff is read again before merging.
