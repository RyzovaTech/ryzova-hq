import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { createSeed } from "@/lib/hq/seed";
import { FounderWorkspace } from "./founder-workspace";

const sample=()=>createSeed("2026-10-31");
describe("Phase 5 Founder Desk screens",()=>{
 it("shows daily briefing and tasks from the same source state",()=>{
  const db=sample();render(<FounderWorkspace state={db} go={()=>{}}/>);
  expect(screen.getByText("Founder Desk")).toBeInTheDocument();
  expect(screen.getByText("Today's reminders")).toBeInTheDocument();
  expect(screen.getByText("Attention queue")).toBeInTheDocument();
  expect(screen.getByText("This week's focus")).toBeInTheDocument();
  expect(screen.queryByText("In-app automation rules")).not.toBeInTheDocument();
 });
 it("edits tasks and reminders and exposes fields for linked entities",()=>{
  render(<FounderWorkspace state={sample()} go={()=>{}}/>);
  fireEvent.click(screen.getByRole("tab",{name:"Tasks & reminders"}));
  expect(screen.getByText("Founder tasks")).toBeInTheDocument();
  expect(screen.getByText("Reminders & follow-ups")).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button",{name:"Add"})[0]!);
  expect(screen.getByRole("dialog",{name:"New founder task"})).toBeInTheDocument();
 });
 it("opens task editor with validation inputs",()=>{
  render(<FounderWorkspace state={sample()} go={()=>{}}/>);
  fireEvent.click(screen.getByRole("button",{name:"New task"}));
  expect(screen.getByRole("dialog",{name:"New founder task"})).toBeInTheDocument();
  expect(screen.getByLabelText("Task title")).toBeInTheDocument();
  expect(screen.getByLabelText("Studio project")).toBeInTheDocument();
 });
 it("offers goal progress, founder notes and quick links",()=>{
  render(<FounderWorkspace state={sample()} go={()=>{}}/>);
  fireEvent.click(screen.getByRole("tab",{name:"Goals & notes"}));
  expect(screen.getByText("Weekly & monthly goals")).toBeInTheDocument();
  expect(screen.getByText("Founder notes")).toBeInTheDocument();
  expect(screen.getByText("Quick links")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Note"}));
  expect(screen.getByRole("dialog",{name:"New note"})).toBeInTheDocument();
 });
 it("has editable weekly review and in-app rule switches",()=>{
  render(<FounderWorkspace state={sample()} go={()=>{}}/>);
  fireEvent.click(screen.getByRole("tab",{name:"Weekly reviews"}));
  expect(screen.getByText("Weekly operating review")).toBeInTheDocument();
  expect(screen.getByLabelText("Review week start")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab",{name:"Automation rules"}));
  expect(screen.getByText("In-app automation rules")).toBeInTheDocument();
  expect(screen.getByLabelText("Enable task_due")).toBeInTheDocument();
  expect(screen.getByText("Current rule results")).toBeInTheDocument();
 });
 it("does not claim GitHub/Vercel are connected and validates manual references",()=>{
  render(<FounderWorkspace state={sample()} go={()=>{}}/>);
  fireEvent.click(screen.getByRole("tab",{name:"Integrations"}));
  expect(screen.getAllByText("Not connected")).toHaveLength(2);
  expect(screen.getByText("Manual source references")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Add reference"}));
  expect(screen.getByRole("dialog",{name:"Add manual reference"})).toBeInTheDocument();
  expect(screen.getByLabelText("Source URL")).toBeInTheDocument();
 });
});
