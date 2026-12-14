import asyncio
import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from google.genai import types

from live_config import gemini, MODEL, CONFIG, answer_tool_call

router = APIRouter()


@router.websocket("/voice")
async def voice(ws: WebSocket):
    await ws.accept()

    try:
        async with gemini.aio.live.connect(
            model=MODEL,
            config=CONFIG
        ) as session:

            async def browser_to_gemini():
                while True:
                    pcm = await ws.receive_bytes()

                    await session.send_realtime_input(
                        audio=types.Blob(
                            data=pcm,
                            mime_type="audio/pcm;rate=16000"
                        )
                    )

            async def gemini_to_browser():
                while True:
                    async for response in session.receive():

                        if response.tool_call:
                            await answer_tool_call(
                                session,
                                response.tool_call
                            )

                        content = response.server_content

                        if not content:
                            continue

                        if content.interrupted:
                            await ws.send_text(
                                json.dumps({"type": "interrupted"})
                            )

                        if content.model_turn:
                            for part in content.model_turn.parts:
                                if part.inline_data:
                                    await ws.send_bytes(
                                        part.inline_data.data
                                    )

                        text = (
                            content.output_transcription
                            and content.output_transcription.text
                        )

                        if text:
                            await ws.send_text(
                                json.dumps({
                                    "type": "caption",
                                    "text": text
                                })
                            )

                        if content.turn_complete:
                            await ws.send_text(
                                json.dumps({"type": "done"})
                            )

            tasks = [
                asyncio.create_task(browser_to_gemini()),
                asyncio.create_task(gemini_to_browser())
            ]

            try:
                await asyncio.wait(
                    tasks,
                    return_when=asyncio.FIRST_COMPLETED
                )
            finally:
                for task in tasks:
                    task.cancel()

                await asyncio.gather(
                    *tasks,
                    return_exceptions=True
                )

    except WebSocketDisconnect:
        print("Browser disconnected from voice agent.")

    except Exception as e:
        print("Voice connection error:", e)

    finally:
        print("Voice session closed.")
