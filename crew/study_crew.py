# study_crew.py - A team of AI agents that creates study plans

import json
import urllib.request
from pathlib import Path

from dotenv import load_dotenv
from crewai import Agent, Task, Crew, Process, LLM
from crewai.tools import tool

# Load the existing Groq API key from backend/.env
env_path = Path(__file__).resolve().parent.parent / "backend" / ".env"
load_dotenv(env_path)

# Connect CrewAI to Groq
llm = LLM(
    model="groq/openai/gpt-oss-120b",
    temperature=0.3
)

# Create a tool that connects to our Ask My Notes API
@tool("Ask My Notes")
def ask_my_notes(question: str) -> str:
    """Ask the student's uploaded notes a question. The backend must be running."""

    body = json.dumps({"question": question}).encode()

    request = urllib.request.Request(
        "http://localhost:8000/ask",
        data=body,
        headers={"Content-Type": "application/json"}
    )

    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read())["answer"]


# Agent 1: Notes Researcher
researcher = Agent(
    role="Notes Researcher",
    goal="Find the most important facts about {topic} in the student's notes",
    backstory="You are careful. You only report what the notes really say.",
    tools=[ask_my_notes],
    llm=llm,
    verbose=True,
)


# Agent 2: Study Coach
coach = Agent(
    role="Study Coach",
    goal="Turn the research into a simple study plan and a short quiz",
    backstory="You are a kind teacher who explains things in simple words.",
    llm=llm,
    verbose=True,
)


# Task 1: Research the uploaded notes
research_task = Task(
    description="Use Ask My Notes 2 or 3 times to research {topic}. Use ONLY information returned by the tool. Do not use general knowledge to fill gaps. If the tool returns Not found in your notes, clearly report that the topic could not be found. Never invent facts.",
    expected_output="A bullet list of 5 to 8 key points supported by retrieved notes, including source names where available. If no relevant information is found, explicitly say so.",
    agent=researcher,
)


# Task 2: Create the study plan and quiz
plan_task = Task(
    description=(
        "Using ONLY the researcher findings, write a 3-day study plan for {topic}. "
        "Include a 5-question quiz with answers. Do not invent facts or introduce topics unsupported by the research. If research found no relevant notes, explain that a reliable study plan cannot be generated."
    ),
    expected_output=(
        "Markdown with Day 1, Day 2, Day 3 sections, followed by the quiz."
    ),
    agent=coach,
    context=[research_task],
    output_file="study_plan.md",
)


# Assemble the Crew
crew = Crew(
    agents=[researcher, coach],
    tasks=[research_task, plan_task],
    process=Process.sequential,
    max_rpm=3,
    verbose=True,
)

if __name__ == "__main__":
    topic = input("What topic should we study? ")
    result = crew.kickoff(inputs={"topic": topic})
    print("\nDone! Open study_plan.md to see your plan.\n")
    print(result)


