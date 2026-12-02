# Repository Guidelines

## Project Structure & Module Organization

This project targets an LC-3 musical keypad for Lab 7. The root currently contains reference materials only:

- `CE 203 Fall 2026 Lab 7.pdf`: assignment requirements and hardware interface.
- `lab7 (1).pdf`: another handout with additional timer and bonus-feature details.
- `936669d1-9020-421a-a317-2edb77c588ce.jpeg`: reference image.

No source, tests, or build scripts are present yet. Keep original references intact. Use descriptive names such as `keypad.asm` for new assembly source; place future test procedures in `tests/` and report materials in `docs/`. Confirm the applicable handout before implementing optional features, since the documents differ.

## Build, Test, and Development Commands

There is no configured command-line build or test runner. When adding source, document the required tools, their versions, and exact build and run commands. Keep setup instructions reproducible from the repository root.

Useful inspection commands:

- `ls -la`: inspect available project files.
- `pdftotext -layout "CE 203 Fall 2026 Lab 7.pdf" -`: read the primary handout as text; requires Poppler.

## Coding Style & Naming Conventions

Use consistent four-space indentation for instructions, uppercase LC-3 mnemonics and directives, and descriptive uppercase labels such as `POLL_KEY` and `NOTE_TABLE`. Define device addresses and note frequencies as named constants. Explain register roles, subroutine inputs/outputs, and condition-code assumptions in semicolon comments. No formatter or linter is configured.

## Testing Guidelines

No testing framework is configured. Choose validation methods appropriate to the implementation and document how to run them. For keypad behavior, cover every key from 1 through 9, held keys, release, and transitions between keys. Check expected frequencies against the applicable handout and verify that releasing a key stops its note.

Record test inputs, expected outputs, and observed results in descriptively named files such as `tests/keypad-cases.md`. No automated coverage threshold exists.

## Commit & Pull Request Guidelines

Git history is unavailable in this workspace, so no existing commit convention can be established. Use concise imperative subjects such as `Add keypad polling loop`. Pull requests should explain behavior changes, identify the applicable requirements, link relevant issues when available, and describe validation methods and results. Include screenshots only when they clarify results.
