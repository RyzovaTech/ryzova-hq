import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { createSeed } from "@/lib/hq/seed";
import { ChartStudio } from "./chart-studio";
import { AnalyticsIntelligence, FounderDecisionReport } from "./insights-dashboard";
import { GrowthIntelligence } from "./growth-intelligence";
import { ValuationStudio } from "./valuation-studio";

describe("Phase 4 BI interface smoke checks",()=>{
 const sample=()=>createSeed("2026-10-31");
 it("presents chart builder and existing saved charts, enabling metric selection",()=>{
  render(<ChartStudio state={sample()}/>);
  expect(screen.getByText("Chart Studio")).toBeInTheDocument();
  expect(screen.getByText("Monthly expense trend")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Create chart"}));
  expect(screen.getByLabelText("Chart metric")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Chart metric"),{target:{value:"mau"}});
  expect(screen.getByText(/summed per-product snapshots can double-count/i)).toBeInTheDocument();
 });
 it("renders analytic KPI cards with MRR/ARR labelled as forecasts",()=>{
  render(<AnalyticsIntelligence state={sample()}/>);
  expect(screen.getByText("Business intelligence")).toBeInTheDocument();
  expect(screen.getByText("Recurring MRR forecast")).toBeInTheDocument();
  expect(screen.getByText("ARR run-rate")).toBeInTheDocument();
 });
 it("offers growth snapshot editor with explicitly optional retention/churn percentages",()=>{
  render(<GrowthIntelligence state={sample()} go={()=>{}}/>);
  expect(screen.getByText("Users & growth intelligence")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Record snapshot"}));
  expect(screen.getByLabelText("Recorded retention (%) · optional")).toBeInTheDocument();
  expect(screen.getByLabelText("Recorded churn (%) · optional")).toBeInTheDocument();
 });
 it("opens both manual and scenario valuation modes with transparent assumptions",()=>{
  render(<ValuationStudio state={sample()}/>);
  expect(screen.getByText("Valuations & scenarios")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Add estimate"}));
  expect(screen.getByLabelText("Estimated amount")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Estimation mode"),{target:{value:"scenario"}});
  expect(screen.getByLabelText("Revenue multiple")).toBeInTheDocument();
  expect(screen.getByLabelText("Risk discount (%)")).toBeInTheDocument();
  expect(screen.getByText("Illustrative scenario estimate")).toBeInTheDocument();
 });
 it("renders founder attention queue and product profitability matrix",()=>{
  render(<FounderDecisionReport state={sample()}/>);
  expect(screen.getByText("Decision report")).toBeInTheDocument();
  expect(screen.getByText("Founder attention queue")).toBeInTheDocument();
  expect(screen.getByText("Product performance matrix")).toBeInTheDocument();
 });
});
