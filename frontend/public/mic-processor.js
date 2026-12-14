class MicProcessor extends AudioWorkletProcessor {
    process(inputs) {
        const samples = inputs[0][0];

        if (samples) {
            this.port.postMessage(samples.slice(0));
        }

        return true;
    }
}

registerProcessor("mic-processor", MicProcessor);
