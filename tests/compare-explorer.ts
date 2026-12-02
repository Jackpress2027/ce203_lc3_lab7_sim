// Optional comparison tool. Reads an external checkout; no Explorer code is vendored.
// The independent spec regression tests remain the correctness authority.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { assemble, Machine } from '../lib/lc3.ts';
const path=process.argv[2];
if(!path) throw Error('Usage: node --experimental-strip-types tests/compare-explorer.ts /path/to/lc3-explorer.html');
const html=readFileSync(path,'utf8');
const core=html.match(/<script id="lc3-core">([\s\S]*?)<\/script>/)?.[1];
if(!core) throw Error('Cannot find the standalone LC3 core');
type Reference={assemble:(s:string)=>{words:{addr:number;value:number}[];diags:{sev:string}[]};simulate:(r:unknown,o:unknown)=>{steps:{pcNew:number;regs:[number,number,number][];mem:[number,number,number][];cc:[number,number]|null}[]}};
const reference=runInNewContext(core+'; LC3;',{}, {timeout:1000}) as Reference;
const cases=[
    ['alu and branch','AND R0,R0,#0\nADD R0,R0,#-1\nNOT R1,R0\nBRz YES\nADD R0,R0,#1\nYES HALT'],
    ['direct and indirect memory','LD R0,V\nST R0,V\nLDI R1,PTR\nSTI R1,PTR\nHALT\nPTR .FILL V\nV .FILL #7'],
    ['subroutine','JSR SUB\nHALT\nSUB ADD R1,R1,#9\nRET'],
    ['JSRR R7','LEA R7,SUB\nJSRR R7\nHALT\nSUB ADD R0,R0,#1\nRET'],
    ['base-relative memory','LEA R1,V\nADD R0,R0,#4\nSTR R0,R1,#0\nLDR R2,R1,#0\nHALT\nV .FILL #0'],
    ['sign extension','LD R1,V\nADD R0,R1,#-16\nAND R2,R0,#-1\nHALT\nV .FILL x8000']
];
for(const [name,body] of cases){
    const src=`.ORIG x3000\n${body}\n.END`, ours=assemble(src), theirs=reference.assemble(src);
    assert.deepEqual(ours.words,Array.from(theirs.words,w=>w.value),`${name}: assembly`);
    const trace=reference.simulate(theirs,{maxSteps:1000});
    const m=new Machine();m.load(ours);const expected=new Uint16Array(8);
    for(const step of trace.steps){m.step();for(const [r,,value] of step.regs)expected[r]=value;assert.deepEqual(m.registers,expected,`${name}: registers`);assert.equal(m.pc,step.pcNew,`${name}: PC`);for(const [address,,value] of step.mem)assert.equal(m.read(address),value,`${name}: memory`);}
    console.log(`PASS ${name}: assembly, registers, PC, memory (${trace.steps.length} instructions)`);
}
console.log('CC and trap output edition differences are verified separately against Appendix A in engine.test.ts.');
