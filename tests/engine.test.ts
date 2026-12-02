import { existsSync, readFileSync } from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assemble, Machine} from '../lib/lc3.ts';
const program = (body:string) => assemble(`.ORIG x3000\n${body}\n.END`);
const run = (m:Machine,n=100) => { for(let i=0;i<n&&!m.halted&&!m.waiting;i++) m.step(); };
test('key presses alone do not program or enable the function generator',()=>{
    const m=new Machine();
    for(let key=1;key<=9;key++) {m.key(key,true);assert.equal(m.read(0x4408),0);assert.equal(m.read(0x440a),0);m.key(key,false);}
});
test('newest key replaces previous key without restoring it on release',()=>{const m=new Machine();m.key(1,true);m.key(5,true);m.key(1,false);assert.equal(m.read(0x4400),0x35);m.key(5,false);assert.equal(m.read(0x4400),0);});
test('timers wrap, clear hold duration on release, and reset on a new press',()=>{const m=new Machine();m.tick(65530);m.key(1,true);m.tick(20);assert.equal(m.read(0x4600),14);assert.equal(m.read(0x4402),20);m.key(1,false);m.tick(100);assert.equal(m.read(0x4402),0);m.key(2,true);assert.equal(m.read(0x4402),0);m.tick(65537);assert.equal(m.read(0x4402),1);});
test('ALU wraps and sets signed condition codes',()=>{const m=new Machine();m.load(program('LD R0, VALUE\nADD R0,R0,#1\nNOT R1,R0\nAND R2,R1,#-1\nHALT\nVALUE .FILL x7FFF'));run(m);assert.equal(m.registers[0],0x8000);assert.equal(m.registers[1],0x7fff);assert.equal(m.cc,1);});
test('branches and subroutine return use incremented PC',()=>{const m=new Machine();m.load(program('AND R0,R0,#0\nBRz NEXT\nADD R0,R0,#7\nNEXT JSR SUB\nHALT\nSUB ADD R0,R0,#1\nRET'));run(m);assert.equal(m.registers[0],1);assert.ok(m.halted);});
test('direct, indirect, base-relative stores and loads',()=>{const m=new Machine();m.load(program('LEA R1, DATA\nADD R0,R0,#7\nSTR R0,R1,#0\nLDR R2,R1,#0\nST R2, DATA\nLDI R3, PTR\nSTI R3,PTR\nHALT\nPTR .FILL DATA\nDATA .BLKW #1'));run(m);assert.equal(m.registers[2],7);assert.equal(m.registers[3],7);});
test('JSRR R7 uses old register value as destination',()=>{const m=new Machine();m.load(program('LEA R7,SUB\nJSRR R7\nHALT\nSUB ADD R0,R0,#1\nRET'));run(m);assert.equal(m.registers[0],1);assert.ok(m.halted);});
test('input traps wait and resume; OUT and IN echo',()=>{const m=new Machine();m.load(program('GETC\nOUT\nIN\nHALT'));m.step();assert.ok(m.waiting);assert.equal(m.pc,0x3000);m.input='AB';m.step();run(m);assert.equal(m.output,'AInput a character> B\n\nHALT\n');assert.ok(m.halted);});
test('PUTS and PUTSP print strings',()=>{const m=new Machine();m.load(program('LEA R0, TEXT\nPUTS\nLEA R0,PACKED\nPUTSP\nHALT\nTEXT .STRINGZ "Hi; there"\nPACKED .FILL x4241\n.FILL #0'));run(m);assert.equal(m.output,'Hi; thereAB\nHALT\n');});
test('reset clears state and reloads original image',()=>{const m=new Machine();const image=program('ADD R0,R0,#1\nHALT');m.load(image);run(m);m.key(4,true);m.tick(50);m.load(image);assert.equal(m.pc,image.origin);assert.equal(m.registers[0],0);assert.equal(m.read(0x4400),0);assert.equal(m.elapsed,0);assert.equal(m.halted,false);});
test('device input registers ignore program writes',()=>{const m=new Machine();m.key(3,true);m.write(0x4400,0);assert.equal(m.read(0x4400),51);m.write(0x4408,587);assert.equal(m.read(0x4408),587);});
test('assembler supports labels, escapes, lowercase and negative binary',()=>{const image=program('start add r0,r0,#-1;comment\nbr START\n.stringz "a\\n"\n.fill b101\n.fill -b10');assert.equal(image.words[0],0x103f);assert.equal(image.words[1],0x0ffe);assert.deepEqual(image.words.slice(2),[97,10,0,5,65534]);});
test('assembler rejects invalid inputs with useful errors',()=>{for(const [body,pattern] of [['ADD R8,R0,#0',/register/],['ADD R0,R0,#16',/range/],['BR MISSING',/Unknown/],['A .FILL #1\nA .FILL #2',/Duplicate/],['.BLKW #-1',/size/],['.FILL #65536',/16-bit/],['TRAP x100',/vector/]] as const) assert.throws(()=>program(body),pattern);assert.throws(()=>assemble('.ORIG xFFFF\n.STRINGZ "a"\n.END'),/memory/);assert.throws(()=>assemble('.ORIG x3000\nHALT'),/END/);});
test('RTI, invalid opcodes, and unsupported traps fail explicitly',()=>{for(const body of ['RTI','.FILL xD000','TRAP x40']){const m=new Machine();m.load(program(body));assert.throws(()=>m.step());}});
test('arbitrary machine memory addresses wrap at 16 bits',()=>{const m=new Machine();m.write(-1,123);assert.equal(m.read(65535),123);m.write(65536,456);assert.equal(m.read(0),456);});

test('audio follows generator controls, mutes, and rejects invalid frequencies',async()=>{
    const {BuzzerAudio}=await import('../lib/audio.ts');
    const gains:number[]=[], frequencies:number[]=[];
    let resumed=false,stopped=false,closed=false;
    const previous=globalThis.AudioContext;
    class FakeContext {
        currentTime=0;sampleRate=48000;destination={};
        createOscillator(){return {type:'',frequency:{setValueAtTime:(v:number)=>frequencies.push(v)},connect(){},start(){},stop(){stopped=true;}};}
        createGain(){return {gain:{value:0,setTargetAtTime:(v:number)=>gains.push(v)},connect(){}};}
        async resume(){resumed=true;}
        async close(){closed=true;}
    }
    globalThis.AudioContext=FakeContext as unknown as typeof AudioContext;
    try {
        const buzzer=new BuzzerAudio();await buzzer.enable();assert.ok(resumed);
        buzzer.update(587,true,.5);assert.equal(frequencies.at(-1),587);assert.equal(gains.at(-1),.06);
        buzzer.update(587,false,.5);assert.equal(gains.at(-1),0);
        buzzer.update(0,true,.5);assert.equal(gains.at(-1),0);
        buzzer.update(30000,true,.5);assert.equal(gains.at(-1),0);
        buzzer.dispose();assert.ok(stopped);assert.ok(closed);
    } finally {globalThis.AudioContext=previous;}
});

// Patt & Patel, second edition, Appendix A: LEA explicitly calls setcc().
test('second-edition LEA sets CC from its computed address, not memory',()=>{
    const m=new Machine();m.load(program('AND R0,R0,#0\nLEA R1,DEST\nBRp YES\nADD R0,R0,#-1\nYES HALT\nDEST .FILL #0'));
    m.step();assert.equal(m.cc,2);m.step();assert.equal(m.cc,1);assert.equal(m.registers[1],0x3005);run(m);assert.equal(m.registers[0],0);
    m.halted=false;m.pc=0xffff;m.memory[0xffff]=0xe200;m.step();assert.equal(m.registers[1],0);assert.equal(m.cc,2);
});
test('IN prompts once while waiting and HALT prints its message',()=>{
    const m=new Machine();m.load(program('IN\nHALT'));m.step();m.step();assert.equal(m.output,'Input a character> ');assert.ok(m.waiting);
    m.input='Q';m.step();m.step();assert.equal(m.output,'Input a character> Q\n\nHALT\n');assert.equal(m.registers[0],81);
});
// Appendix A table A.2 terminates PUTSP on a zero WORD, unlike Explorer.
test('second-edition PUTSP continues after an empty high byte until a zero word',()=>{
    const m=new Machine();m.load(program('LEA R0,TEXT\nPUTSP\nHALT\nTEXT .FILL x0041\n.FILL x4342\n.FILL x0000'));run(m);assert.equal(m.output,'ABC\nHALT\n');
});
test('stores and subroutine linkage preserve CC',()=>{
    const m=new Machine();m.load(program('ADD R0,R0,#-1\nST R0,VALUE\nJSR SUB\nHALT\nSUB RET\nVALUE .FILL #0'));run(m);assert.equal(m.cc,4);assert.equal(m.read(0x3005),0xffff);
});

test('unmodified test.asm leaves WAIT_FOR_RELEASE, stops, and accepts each subsequent note',{skip:!existsSync(new URL('../test.asm',import.meta.url))},()=>{
    const image=assemble(readFileSync(new URL('../test.asm',import.meta.url),'utf8'));
    const m=new Machine();m.load(image);run(m);
    [440,466,493,523,554,587,622,698,783].forEach((frequency,i)=>{
        m.key(i+1,true);m.tick(250+i*13);run(m,500);
        assert.equal(m.read(0x4408),frequency,`key ${i+1} frequency`);
        assert.notEqual(m.read(0x440a),0,`key ${i+1} output enabled`);
        m.key(i+1,false);
        assert.equal(m.read(0x4400),0);assert.equal(m.read(0x4402),0);
        run(m,500);
        assert.equal(m.read(0x440a),0,`key ${i+1} release disables output`);
        m.tick(100);assert.equal(m.read(0x4402),0,'released KPSR stays clear');
    });
});
test('stale releases do not reset the current key timer; focus loss clears both input registers',()=>{
    const m=new Machine();m.key(1,true);m.tick(10);m.key(5,true);m.tick(25);m.key(1,false);
    assert.equal(m.read(0x4400),0x35);assert.equal(m.read(0x4402),25);
    m.key(0,false);assert.equal(m.read(0x4400),0);assert.equal(m.read(0x4402),0);m.tick(20);assert.equal(m.read(0x4402),0);
});
