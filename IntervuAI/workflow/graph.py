"""LangGraph orchestration wiring Evaluator, Roadmap, Resource, Report, and PDF generation."""

from __future__ import annotations

from langgraph.graph import END, StateGraph

from agents.evaluator_agent import EvaluatorAgent
from agents.report_agent import ReportAgent
from agents.resource_agent import ResourceAgent
from agents.roadmap_agent import RoadmapAgent
from services.pdf_service import generate_interview_pdf
from workflow.state import InterviewWorkflowState


def _evaluate_node(state: InterviewWorkflowState) -> InterviewWorkflowState:
    agent = EvaluatorAgent()
    evaluation = agent.evaluate(state["profile"], state["transcript"])
    return {"evaluation": evaluation}


def _roadmap_node(state: InterviewWorkflowState) -> InterviewWorkflowState:
    agent = RoadmapAgent()
    roadmap = agent.generate_roadmap(state["profile"], state["evaluation"])
    return {"roadmap": roadmap}


def _resource_node(state: InterviewWorkflowState) -> InterviewWorkflowState:
    agent = ResourceAgent()
    resources = agent.recommend(state["profile"], state["evaluation"])
    return {"resources": resources}


def _report_node(state: InterviewWorkflowState) -> InterviewWorkflowState:
    agent = ReportAgent()
    report_content = agent.generate_report_content(state["profile"], state["evaluation"])
    pdf_bytes = generate_interview_pdf(
        profile=state["profile"],
        evaluation=state["evaluation"],
        roadmap=state["roadmap"],
        resources=state["resources"],
        report=report_content,
    )
    return {"report_content": report_content, "pdf_bytes": pdf_bytes}


def build_post_interview_graph():
    """Compile the LangGraph pipeline executed when a candidate completes an interview."""
    graph = StateGraph(InterviewWorkflowState)
    graph.add_node("evaluate", _evaluate_node)
    graph.add_node("roadmap", _roadmap_node)
    graph.add_node("resources", _resource_node)
    graph.add_node("report", _report_node)

    graph.set_entry_point("evaluate")
    graph.add_edge("evaluate", "roadmap")
    graph.add_edge("roadmap", "resources")
    graph.add_edge("resources", "report")
    graph.add_edge("report", END)

    return graph.compile()


def run_evaluation_pipeline(initial_state: InterviewWorkflowState) -> InterviewWorkflowState:
    """Invoke the compiled LangGraph evaluation, roadmap, resource, and PDF workflow."""
    compiled = build_post_interview_graph()
    return compiled.invoke(initial_state)
