# Architecture exceptions

How a place that breaks a rule of `architecture.yaml` is classified. The owner agreed this policy on 2026-12-17. Whoever writes or reviews a change applies it; a case it does not settle goes to the owner.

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

For a pair of folders, "It imports a type only" means one of the two directions between the folders imports types only, so nothing runs in a circle; the check enforces it, and when both directions import a value, each value import of the direction with fewer is a finding.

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

The pull-request check stops a change that adds an entry to an exempting list, or changes how a rule judges, until the `blueprint-exception` label is on it. On a pull request into `staging` or `main` the label is the owner's sign-off: only the owner adds it.
