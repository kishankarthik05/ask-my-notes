import asyncio
import pyaudio

from google.genai import types
from live_config import gemini, MODEL, CONFIG, answer_tool_call

FORMAT = pyaudio.paInt16
CHANNELS = 1
CHUNK = 1024

MIC_RATE = 16000
SPEAKER_RATE = 24000

pya = pyaudio.PyAudio()
speaker_queue = asyncio.Queue()


async def listen(session):
    mic = await asyncio.to_thread(
        pya.open,
        format=FORMAT,
        channels=CHANNELS,
        rate=MIC_RATE,
        input=True,
        frames_per_buffer=CHUNK
    )

    print("Microphone active. Speak now!")

    while True:
        data = await asyncio.to_thread(
            mic.read,
            CHUNK,
            exception_on_overflow=False
        )

        await session.send_realtime_input(
            audio=types.Blob(
                data=data,
                mime_type="audio/pcm;rate=16000"
            )
        )


async def receive(session):
    while True:
        async for response in session.receive():

            if response.tool_call:
                await answer_tool_call(session, response.tool_call)

            content = response.server_content

            if not content:
                continue

            if content.interrupted:
                while not speaker_queue.empty():
                    speaker_queue.get_nowait()

            if content.model_turn:
                for part in content.model_turn.parts:
                    if part.inline_data:
                        speaker_queue.put_nowait(
                            part.inline_data.data
                        )

            if content.output_transcription:
                if content.output_transcription.text:
                    print(
                        content.output_transcription.text,
                        end="",
                        flush=True
                    )

            if content.turn_complete:
                print()


async def speak():
    speaker = await asyncio.to_thread(
        pya.open,
        format=FORMAT,
        channels=CHANNELS,
        rate=SPEAKER_RATE,
        output=True
    )

    while True:
        data = await speaker_queue.get()
        await asyncio.to_thread(speaker.write, data)


async def main():
    async with gemini.aio.live.connect(
        model=MODEL,
        config=CONFIG
    ) as session:

        print("Connected! Start talking. Press Ctrl+C to stop.")

        async with asyncio.TaskGroup() as tg:
            tg.create_task(listen(session))
            tg.create_task(receive(session))
            tg.create_task(speak())


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nVoice agent stopped.")
    finally:
        pya.terminate()
