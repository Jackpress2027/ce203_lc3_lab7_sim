export type Image = { origin: number; words: number[]; lines: Record<number, number> };
export const hex = (n: number) => 'x' + (n & 65535).toString(16).toUpperCase().padStart(4, '0');
const ops = 'ADD AND NOT LD LDI LDR LEA ST STI STR JSR JSRR JMP RET RTI TRAP HALT GETC OUT PUTS IN PUTSP NOP'.split(' ');
const known = (s: string) => ops.includes(s) || /^BR[NZP]*$/.test(s) || s.startsWith('.');
const literal = (s: string) => /^#?-?\d+$/.test(s) ? Number(s.replace('#', '')) : /^-?X[0-9A-F]+$/i.test(s) ? parseInt(s.replace(/x/i, ''), 16) : /^-?B[01]+$/i.test(s) ? parseInt(s.replace(/b/i, ''), 2) : NaN;
export function assemble(source: string): Image {
    const symbols: Record<string, number> = {}; const rows: { op: string; args: string[]; address: number; line: number }[] = [];
    let address = 0, origin = -1, ended = false;
    const fail = (line: number, message: string): never => { throw new Error(`Line ${line}: ${message}`); };
    source.split(/\r?\n/).forEach((raw, index) => {
        if (ended) return;
        const line = index + 1;
        const tokens = raw.match(/"(?:\\.|[^"\\])*"|;.*|[^\s,;]+/g)?.filter(t => !t.startsWith(';')) || [];
        if (!tokens.length) return;
        if (!known(tokens[0].toUpperCase())) {
            const label = tokens.shift()!.replace(/:$/, '').toUpperCase();
            if (!/^[A-Z_][A-Z0-9_]*$/.test(label) || /^R[0-7]$/.test(label)) fail(line, 'Invalid label');
            if (origin < 0) fail(line, 'Labels must follow .ORIG');
            if (label in symbols) fail(line, `Duplicate label ${label}`);
            symbols[label] = address;
        }
        if (!tokens.length) return;
        const op = tokens.shift()!.toUpperCase();
        if (op === '.ORIG') {
            if (origin >= 0 || tokens.length !== 1) fail(line, 'Use one .ORIG with one address');
            origin = address = literal(tokens[0]);
            if (!Number.isInteger(origin) || origin < 0 || origin > 65535) fail(line, 'Invalid origin');
            return;
        }
        if (origin < 0) fail(line, 'Program must start with .ORIG');
        if (op === '.END') { if (tokens.length) fail(line, '.END takes no operands'); ended = true; return; }
        let size = 1;
        if (op === '.BLKW') { size = literal(tokens[0]); if (tokens.length !== 1 || !Number.isInteger(size) || size < 0 || size > 65536) fail(line, 'Invalid .BLKW size'); }
        if (op === '.STRINGZ') {
            try { if (tokens.length !== 1) throw Error(); size = (JSON.parse(tokens[0]) as string).length + 1; } catch { fail(line, 'Invalid quoted string'); }
        }
        if (address + size > 65536) fail(line, 'Program exceeds memory');
        rows.push({ op, args: tokens, address, line }); address += size;
    });
    if (origin < 0) throw Error('Missing .ORIG');
    if (!ended) throw Error('Missing .END');
    const words: number[] = [], lines: Record<number, number> = {};
    for (const row of rows) {
        const { op, args: a, address: pc, line } = row;
        const count = (n: number) => { if (a.length !== n) fail(line, `${op} expects ${n} operand(s)`); };
        const reg = (s: string) => { if (!/^R[0-7]$/i.test(s || '')) fail(line, `Invalid register ${s}`); return Number(s[1]); };
        const value = (s: string) => { const v = symbols[s?.toUpperCase()] ?? literal(s || ''); if (!Number.isInteger(v)) fail(line, `Unknown label or number ${s}`); return v; };
        const field = (s: string, bits: number, relative = false) => {
            let v = value(s); if (relative && s.toUpperCase() in symbols) v -= pc + 1;
            if (v < -(2 ** (bits - 1)) || v >= 2 ** (bits - 1)) fail(line, `${s} is outside signed ${bits}-bit range`);
            return v & ((1 << bits) - 1);
        };
        const emit = (v: number) => { lines[origin + words.length] = line; words.push(v & 65535); };
        if (op === '.BLKW') { for (let i = 0; i < literal(a[0]); i++) emit(0); continue; }
        if (op === '.STRINGZ') { for (const c of (JSON.parse(a[0]) as string).split('')) emit(c.charCodeAt(0)); emit(0); continue; }
        if (op === '.FILL') { count(1); const v = value(a[0]); if (v < -32768 || v > 65535) fail(line, 'Word outside 16-bit range'); emit(v); continue; }
        let w = 0;
        if (op === 'ADD' || op === 'AND') { count(3); w = (op === 'ADD' ? 0x1000 : 0x5000) | reg(a[0]) << 9 | reg(a[1]) << 6 | (/^R/i.test(a[2]) && /^R\d$/i.test(a[2]) ? reg(a[2]) : 32 | field(a[2], 5)); }
        else if (op === 'NOT') { count(2); w = 0x903f | reg(a[0]) << 9 | reg(a[1]) << 6; }
        else if (/^BR[NZP]*$/.test(op)) { count(1); const flags = op.slice(2) || 'NZP'; w = (flags.includes('N') ? 0x800 : 0) | (flags.includes('Z') ? 0x400 : 0) | (flags.includes('P') ? 0x200 : 0) | field(a[0], 9, true); }
        else if (['LD','LDI','LEA','ST','STI'].includes(op)) { count(2); w = ({LD:0x2000,LDI:0xa000,LEA:0xe000,ST:0x3000,STI:0xb000} as Record<string,number>)[op] | reg(a[0]) << 9 | field(a[1],9,true); }
        else if (op === 'LDR' || op === 'STR') { count(3); w = (op === 'LDR' ? 0x6000 : 0x7000) | reg(a[0]) << 9 | reg(a[1]) << 6 | field(a[2],6); }
        else if (op === 'JSR') { count(1); w = 0x4800 | field(a[0],11,true); }
        else if (op === 'JSRR' || op === 'JMP') { count(1); w = (op === 'JMP' ? 0xc000 : 0x4000) | reg(a[0]) << 6; }
        else if (op === 'RET' || op === 'RTI' || op === 'NOP') { count(0); w = op === 'RET' ? 0xc1c0 : op === 'RTI' ? 0x8000 : 0; }
        else if (op === 'TRAP') { count(1); const v = value(a[0]); if (v < 0 || v > 255) fail(line, 'Invalid trap vector'); w = 0xf000 | v; }
        else if (['GETC','OUT','PUTS','IN','PUTSP','HALT'].includes(op)) { count(0); w = 0xf020 + ['GETC','OUT','PUTS','IN','PUTSP','HALT'].indexOf(op); }
        else fail(line, `Unknown operation ${op}`);
        emit(w);
    }
    if (!words.length) throw Error('Program is empty');
    return { origin, words, lines };
}
const sx = (v: number, bits: number) => (v << (32 - bits)) >> (32 - bits);
export class Machine {
    memory = new Uint16Array(65536); registers = new Uint16Array(8); pc = 0; cc = 2;
    halted = false; waiting = false; output = ''; input = ''; instructions = 0; elapsed = 0; pressedAt = 0; active = 0; private inputPromptPc: number | null = null;
    load(image: Image) { this.memory.fill(0); this.registers.fill(0); this.memory.set(image.words, image.origin); this.pc = image.origin; this.cc = 2; this.halted = false; this.waiting = false; this.output = ''; this.input = ''; this.instructions = 0; this.elapsed = 0; this.active = 0; this.inputPromptPc = null; }
    read(a: number) { return this.memory[a & 65535]; }
    write(a: number, v: number) { a &= 65535; if ([0x4400,0x4402,0x4600].includes(a)) return; this.memory[a] = v & 65535; }
    setRegister(i: number, v: number) { this.registers[i] = v & 65535; this.cc = this.registers[i] === 0 ? 2 : this.registers[i] & 0x8000 ? 4 : 1; }
    key(key: number, down: boolean) {
        if (down) { this.active = key; this.memory[0x4400] = 48 + key; this.pressedAt = this.elapsed; this.memory[0x4402] = 0; }
        else if (this.active === key || key === 0) { this.active = 0; this.memory[0x4400] = 0; this.memory[0x4402] = 0; }
    }
    tick(ms: number) { this.elapsed += ms; this.memory[0x4600] = Math.floor(this.elapsed) & 65535; if (this.active) this.memory[0x4402] = Math.floor(this.elapsed - this.pressedAt) & 65535; }
    step() {
        if (this.halted) return;
        const at = this.pc, w = this.read(at), op = w >>> 12, d = w >> 9 & 7, s = w >> 6 & 7;
        this.pc = (this.pc + 1) & 65535; this.waiting = false;
        const off = sx(w & 511,9), r = this.registers;
        switch (op) {
            case 0: if ((w >> 9 & this.cc) !== 0) this.pc = this.pc + off & 65535; break;
            case 1: this.setRegister(d, r[s] + (w & 32 ? sx(w & 31,5) : r[w & 7])); break;
            case 2: this.setRegister(d, this.read(this.pc + off)); break;
            case 3: this.write(this.pc + off, r[d]); break;
            case 4: { const target = w & 0x800 ? this.pc + sx(w & 2047,11) : r[s]; r[7] = this.pc; this.pc = target & 65535; break; }
            case 5: this.setRegister(d, r[s] & (w & 32 ? sx(w & 31,5) : r[w & 7])); break;
            case 6: this.setRegister(d, this.read(r[s] + sx(w & 63,6))); break;
            case 7: this.write(r[s] + sx(w & 63,6), r[d]); break;
            case 8: throw Error(`RTI requires supervisor support at ${hex(at)}`);
            case 9: this.setRegister(d, ~r[s]); break;
            case 10: this.setRegister(d, this.read(this.read(this.pc + off))); break;
            case 11: this.write(this.read(this.pc + off), r[d]); break;
            case 12: this.pc = r[s]; break;
            case 13: throw Error(`Illegal opcode at ${hex(at)}`);
            case 14: this.setRegister(d, this.pc + off); break;
            case 15: {
                const trap = w & 255;
                if (trap < 0x20 || trap > 0x25) throw Error(`Unsupported trap ${hex(trap)} at ${hex(at)}`);
                if (trap === 0x23 && this.inputPromptPc !== at) { this.output += 'Input a character> '; this.inputPromptPc = at; }
                if ((trap === 0x20 || trap === 0x23) && !this.input.length) { this.pc = at; this.waiting = true; return; }
                r[7] = this.pc;
                if (trap === 0x25) { this.halted = true; this.output += '\nHALT\n'; }
                else if (trap === 0x20 || trap === 0x23) { r[0] = this.input.charCodeAt(0) & 255; this.input = this.input.slice(1); if (trap === 0x23) { this.output += String.fromCharCode(r[0]) + '\n'; this.inputPromptPc = null; } }
                else if (trap === 0x21) this.output += String.fromCharCode(r[0] & 255);
                else {
                    let ptr = r[0], terminated = false;
                    for (let i = 0; i < 65536; i++) { const char = this.read(ptr++); if (!char) { terminated = true; break; } this.output += String.fromCharCode(char & 255); if (trap === 0x24 && char >> 8) this.output += String.fromCharCode(char >> 8); }
                    if (!terminated) throw Error('Unterminated console string');
                }
                this.output = this.output.slice(-16000); break;
            }
        }
        this.instructions++;
    }
}
