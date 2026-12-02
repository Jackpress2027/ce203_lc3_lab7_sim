export class BuzzerAudio {
    context: AudioContext | null = null;
    oscillator: OscillatorNode | null = null;
    gain: GainNode | null = null;
    async enable() {
        if (!this.context) {
            this.context = new AudioContext(); this.oscillator = this.context.createOscillator();
            this.gain = this.context.createGain(); this.gain.gain.value = 0;
            this.oscillator.type = 'square'; this.oscillator.connect(this.gain); this.gain.connect(this.context.destination); this.oscillator.start();
        }
        await this.context.resume();
    }
    update(frequency:number, enabled:boolean, volume:number) {
        if (!this.context || !this.oscillator || !this.gain) return;
        const valid = frequency > 0 && frequency < this.context.sampleRate / 2;
        if(valid) this.oscillator.frequency.setValueAtTime(frequency,this.context.currentTime);
        this.gain.gain.setTargetAtTime(enabled && valid ? volume * .12 : 0,this.context.currentTime,.004);
    }
    dispose() { this.oscillator?.stop(); void this.context?.close(); }
}
