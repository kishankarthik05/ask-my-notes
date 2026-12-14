import { useRef, useState } from "react";

const VOICE_URL = "ws://localhost:8000/voice";

function toPCM16(samples) {
    const pcm = new Int16Array(samples.length);

    for (let i = 0; i < samples.length; i++) {
        const sample = Math.max(-1, Math.min(1, samples[i]));
        pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }

    return pcm.buffer;
}

function Voice({ onResponse }) {
    const [on, setOn] = useState(false);
    const live = useRef({});
    const responseText = useRef("");

    async function startMic(ws) {
        const micCtx = new AudioContext({ sampleRate: 16000 });
        await micCtx.audioWorklet.addModule("/mic-processor.js");

        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true
            }
        });

        const worklet = new AudioWorkletNode(micCtx, "mic-processor");
        micCtx.createMediaStreamSource(stream).connect(worklet);

        let saved = [];

        worklet.port.onmessage = (e) => {
            saved.push(...e.data);

            if (saved.length >= 1600 && ws.readyState === WebSocket.OPEN) {
                ws.send(toPCM16(saved));
                saved = [];
            }
        };

        return { micCtx, stream, worklet };
    }

    function startSpeaker(ws) {
        const speakerCtx = new AudioContext({ sampleRate: 24000 });

        let playAt = 0;
        let playing = [];

        ws.onmessage = (e) => {
            if (typeof e.data === "string") {
                const msg = JSON.parse(e.data);

                if (msg.type === "caption") {
                    responseText.current += msg.text;
                }

                if (msg.type === "done") {
                    const finalText = responseText.current.trim();

                    if (finalText) {
                        onResponse(finalText);
                    }

                    responseText.current = "";
                }

                if (msg.type === "interrupted") {
                    playing.forEach((s) => {
                        try { s.stop(); } catch {}
                    });

                    playing = [];
                    playAt = 0;
                    responseText.current = "";
                }

                return;
            }

            const pcm = new Int16Array(e.data);
            const sound = speakerCtx.createBuffer(1, pcm.length, 24000);
            const channel = sound.getChannelData(0);

            for (let i = 0; i < pcm.length; i++) {
                channel[i] = pcm[i] / 0x8000;
            }

            const source = speakerCtx.createBufferSource();
            source.buffer = sound;
            source.connect(speakerCtx.destination);

            playAt = Math.max(playAt, speakerCtx.currentTime);
            source.start(playAt);
            playAt += sound.duration;

            playing.push(source);

            source.onended = () => {
                playing = playing.filter((s) => s !== source);
            };
        };

        return speakerCtx;
    }

    async function start() {
        responseText.current = "";

        const ws = new WebSocket(VOICE_URL);
        ws.binaryType = "arraybuffer";

        const speakerCtx = startSpeaker(ws);
        live.current = { ws, speakerCtx };

        ws.onclose = () => {
            if (live.current.ws === ws) stop();
        };

        try {
            await new Promise((resolve, reject) => {
                ws.onopen = resolve;
                ws.onerror = () => reject(
                    new Error("Could not connect to the voice server.")
                );
            });

            const { micCtx, stream, worklet } = await startMic(ws);

            live.current = {
                ws,
                speakerCtx,
                micCtx,
                stream,
                worklet
            };

            setOn(true);
        } catch (err) {
            alert("Voice connection problem: " + err.message);
            stop();
        }
    }

    function stop() {
        const { ws, micCtx, speakerCtx, stream, worklet } = live.current;
        live.current = {};

        if (ws && ws.readyState < WebSocket.CLOSING) {
            ws.close();
        }

        if (worklet) worklet.disconnect();

        if (stream) {
            stream.getTracks().forEach((track) => track.stop());
        }

        if (micCtx && micCtx.state !== "closed") micCtx.close();
        if (speakerCtx && speakerCtx.state !== "closed") speakerCtx.close();

        responseText.current = "";
        setOn(false);
    }

    return (
        <div className="voice">
            <button
                className={on ? "talk on" : "talk"}
                onClick={on ? stop : start}
            >
                {on ? "⏹ Stop" : "🎙 Talk to Study Buddy"}
            </button>
        </div>
    );
}

export default Voice;
