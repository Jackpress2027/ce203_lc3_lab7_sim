# LC-3 compatibility and Explorer comparison

The CPU targets the **second-edition Patt & Patel LC-3 ISA**, with host-serviced standard traps and the assignment's custom keypad and generator registers. It does not emulate a complete operating system or supervisor-mode machine.

## Sources of truth

- [Patt & Patel, Appendix A: The LC-3 ISA](https://www.cs.auckland.ac.nz/courses/compsci210s2c/resources/PattPatelAppA.pdf): instruction encodings/semantics, section A.3; standard services, table A.2.
- [University of Illinois toolchain guidance](https://courses.grainger.illinois.edu/ece220/fa2026/pages/toolchain/lc3tools/): confirms that second and third editions differ in LEA condition codes and TRAP return linkage.
- The two supplied Lab 7 handouts define custom MMIO addresses and note frequencies. Their extra timer registers are implemented as an extension, not standard LC-3 devices.

[LC-3 Explorer](https://github.com/caslab-code/ce203-lc3-explorer/) is a design reference and independent comparison target, not the correctness oracle. Audited repository revision: `1778ebe2541e76f76846905915219665f4284569`. Its LICENSE explicitly states that the code has no license. No Explorer source is copied into this application.

## Differences and decisions

| Behavior | This application | Explorer | Basis |
| --- | --- | --- | --- |
| LEA condition codes | Updates N/Z/P from the effective address | Preserves N/Z/P | Second-edition LEA operation explicitly includes `setcc()`; Explorer chooses newer behavior |
| Standard TRAP linkage | Host service, R7 receives incremented PC | Same shortcut | Second-edition linkage; neither app models execution through the full OS trap vector table |
| PUTSP termination | Stops at a zero word; skips an empty high byte | Stops at an empty high byte | Second-edition table A.2 specifies a zero word terminator |
| IN prompt | Prints once before waiting, then echoes input | Prints when completing input | Table A.2 requires a prompt and echo; exact prompt wording is not prescribed |
| HALT message | Prints a message and stops | Stops without console text | Table A.2 requires a console message; exact wording is not prescribed |
| Keypad/generator/timers | Implements assignment devices | No assignment devices | Lab requirements |
| Infinite polling | Runs until paused; bounded worker batches keep UI responsive | Precomputes up to a fixed instruction limit | Continuous input polling is necessary for the musical keypad |

The standard services are functional shortcuts, not cycle-accurate trap implementations. Their CPU-internal intermediate effects, actual OS routines, supervisor stacks, interrupts, and custom vectors are not emulated. Unsupported privileged operations and traps fail explicitly. Pausing freezes virtual elapsed time and silences audio without changing generator registers. These are debugger policies, not ISA rules.

## Verification

`npm test` includes 22 independent engine, assembler, device, and audio tests. Spec regressions cover LEA flags, store/linkage flag preservation, IN prompting, HALT text, and PUTSP zero-word termination.

For an optional differential check, obtain a separate Explorer checkout and run:

```sh
node --experimental-strip-types tests/compare-explorer.ts /path/to/ce203-lc3-explorer/lc3-explorer.html
```

The tool evaluates only Explorer's standalone, DOM-free core in a VM with a timeout. Six programs compare assembled words and per-instruction registers, PC, and memory writes. Edition-sensitive flags and console outputs are checked by the independent spec tests, not forced to match Explorer. This is targeted regression evidence, not exhaustive ISA certification.

## KPSR release regression

The supplied `test.asm` polls KPSR until zero before disabling FGCR. KPSR must clear on release along with KPDR. Retaining its last nonzero duration stranded that program in WAIT_FOR_RELEASE; this was a device-model bug, not an instruction-decoding or audio bug. The unchanged file is now exercised across all nine frequencies, and tests also cover stale releases and focus-loss cleanup. The assembler stops at the first `.END`; the separate diagnostic program later in `test.asm` is not executed.
