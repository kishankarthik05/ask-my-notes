import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

from tools import search_notes

# Load API keys from backend/.env
load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")

if not API_KEY:
    raise ValueError("GEMINI_API_KEY is missing from the .env file.")

# Initialize Gemini
gemini = genai.Client(api_key=API_KEY, http_options=types.HttpOptions(api_version="v1beta"))

# Gemini Live model
MODEL = "gemini-3.8-live"

# Declare the notes-searching tool
search_notes_tool = types.FunctionDeclaration(
    name="search_notes",
    description="Search the student's uploaded PDF notes for relevant information.",
    parameters={
        "type": "OBJECT",
        "properties": {
            "query": {
                "type": "STRING",
                "description": "The topic or question to search for in the student's notes."
            }
        },
        "required": ["query"]
    }
)

# Live API configuration
CONFIG = types.LiveConnectConfig(
    response_modalities=["AUDIO"],
    system_instruction=types.Content(
        parts=[
            types.Part(
                text=(
                    "You are Study Buddy, a friendly voice-based study assistant. "
                    "Answer in simple words. Use the search_notes tool whenever "
                    "the student asks about their uploaded notes. Base note-related "
                    "answers on the retrieved content. Mention the source file "
                    "and page when available."
                )
            )
        ]
    ),
    tools=[
        types.Tool(function_declarations=[search_notes_tool])
    ],
    input_audio_transcription=types.AudioTranscriptionConfig(),
    output_audio_transcription=types.AudioTranscriptionConfig()
)
import asyncio

async def answer_tool_call(session, tool_call):
    replies = []

    for fc in tool_call.function_calls:
        print(f"Searching notes: {fc.args}")

        if fc.name == "search_notes":
            result = await asyncio.to_thread(
                search_notes,
                **(fc.args or {})
            )
        else:
            result = "Unknown tool."

        replies.append(
            types.FunctionResponse(
                id=fc.id,
                name=fc.name,
                response={"result": result}
            )
        )

    await session.send_tool_response(
        function_responses=replies
    )

