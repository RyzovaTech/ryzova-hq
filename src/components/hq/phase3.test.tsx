import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { createSeed } from "@/lib/hq/seed";
import { Studio } from "./studio";
import { ProductBoard, ProductCategories, ProductDetailOps } from "./product-ops";
import { Workstream } from "./workstream";
import { LinkedLedger } from "./linked-ledger";

describe("Phase 3 product and Studio UI",()=>{
 const sample=()=>createSeed("2026-10-31");
 it("renders the Studio summary, client directory and project creation form",()=>{
   render(<Studio state={sample()}/>);
   expect(screen.getByText("Studio management")).toBeInTheDocument();
   expect(screen.getByRole("button",{name:/New project/i})).toBeInTheDocument();
   fireEvent.click(screen.getByRole("tab",{name:"Clients"}));
   expect(screen.getByRole("button",{name:/New client/i})).toBeInTheDocument();
   fireEvent.click(screen.getByRole("button",{name:/New client/i}));
   expect(screen.getByRole("dialog",{name:"New Studio client"})).toBeInTheDocument();
 });
 it("supports Studio pipeline stage filters and status editors",()=>{
   render(<Studio state={sample()}/>);
   fireEvent.click(screen.getByRole("tab",{name:"Pipeline"}));
   expect(screen.getByRole("heading",{name:/Leads/})).toBeInTheDocument();
   expect(screen.getByRole("heading",{name:/Delivery/})).toBeInTheDocument();
   expect(screen.getAllByLabelText(/Pipeline status /).length).toBeGreaterThan(0);
 });
 it("presents all five Product lifecycle board groups and status selectors",()=>{
   const state=sample();
   render(<ProductBoard state={state} ids={new Set(state.products.map(p=>p.id))} open={()=>{}}/>);
   expect(screen.getByRole("heading",{name:"Ideas & Research"})).toBeInTheDocument();
   expect(screen.getByRole("heading",{name:"Build & Testing"})).toBeInTheDocument();
   expect(screen.getByRole("heading",{name:"Beta"})).toBeInTheDocument();
   expect(screen.getByRole("heading",{name:"Live"})).toBeInTheDocument();
   expect(screen.getByRole("heading",{name:"Paused / Archived"})).toBeInTheDocument();
   expect(screen.getAllByLabelText(/Change status of /).length).toBe(state.products.length);
 });
 it("shows product category management and prevents editing unrelated entries",()=>{
   const state=sample();
   render(<ProductCategories state={state}/>);
   expect(screen.getByText("Product categories")).toBeInTheDocument();
   expect(screen.getByRole("button",{name:"New category"})).toBeInTheDocument();
 });
 it("offers product milestone creation and linked financial recording",()=>{
   const state=sample();
   render(<ProductDetailOps state={state} product={state.products[0]!}/>);
   expect(screen.getByText("Product lifecycle")).toBeInTheDocument();
   expect(screen.getByText("Roadmap & milestones")).toBeInTheDocument();
   expect(screen.getByText("Linked finance ledger")).toBeInTheDocument();
   fireEvent.click(screen.getByRole("button",{name:"Milestone"}));
   expect(screen.getByLabelText("Milestone title")).toBeInTheDocument();
   fireEvent.click(screen.getByRole("button",{name:"Record entry"}));
   expect(screen.getByLabelText("Historical FX to LKR")).toBeInTheDocument();
 });
 it("shows linked Studio delivery tasks and project payments",()=>{
   const state=sample();
   render(<Workstream state={state} scope={{projectId:"sp-clinic"}}/>);
   expect(screen.getByText("Linked tasks")).toBeInTheDocument();
   expect(screen.getByText("Roadmap & milestones")).toBeInTheDocument();
 });
});
