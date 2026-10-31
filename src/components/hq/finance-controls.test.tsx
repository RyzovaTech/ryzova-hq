import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { createSeed } from "@/lib/hq/seed";
import { FinanceControls } from "./finance-controls";
import { FinanceReview } from "./finance-review";

describe("Finance controls — demo UI smoke tests",()=>{
  const state=()=>createSeed("2026-10-31");
  it("opens the Accounts tab and can edit an account without resetting the opening balance",()=>{
    render(<FinanceControls state={state()}/>);
    expect(screen.getByText("Payment accounts")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button",{name:"Edit"})[0]!);
    expect(screen.getByText(/Existing opening balance is frozen/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Account name")).toBeInTheDocument();
  });
  it("shows budget controls and monthly category spend",()=>{
    render(<FinanceControls state={state()}/>);
    fireEvent.click(screen.getByRole("tab",{name:"Budgets"}));
    expect(screen.getByText("Monthly spending budgets")).toBeInTheDocument();
    expect(screen.getByLabelText("Budget month")).toBeInTheDocument();
  });
  it("shows recurring rules and allows edit of an existing rule",()=>{
    render(<FinanceControls state={state()}/>);
    fireEvent.click(screen.getByRole("tab",{name:"Recurring"}));
    expect(screen.getByText("Recurring income & expenses")).toBeInTheDocument();
    const edit=screen.getAllByRole("button",{name:/^Edit /})[0]!;
    fireEvent.click(edit);
    expect(screen.getByLabelText("Product (optional)")).toBeInTheDocument();
    expect(screen.getByLabelText("Studio project (optional)")).toBeInTheDocument();
  });
  it("has category management and a dated USD/LKR conversion calculator",()=>{
    render(<FinanceControls state={state()}/>);
    fireEvent.click(screen.getByRole("tab",{name:"Categories"}));
    expect(screen.getByText("Income & expense categories")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab",{name:"FX rates"}));
    expect(screen.getByText("USD / LKR exchange-rate history")).toBeInTheDocument();
    expect(screen.getByLabelText("Currency conversion amount")).toBeInTheDocument();
    expect(screen.getByLabelText("Historical rate date")).toBeInTheDocument();
  });
  it("previews valid CSV rows and blocks malformed CSV before import",()=>{
    render(<FinanceControls state={state()}/>);
    fireEvent.click(screen.getByRole("tab",{name:"CSV import"}));
    const input=screen.getByLabelText("CSV text");
    fireEvent.change(input,{target:{value:"date,type,amount,currency,fx_rate,reference\n2026-10-01,income,10,USD,299.5,NEW-2026-10"}});
    expect(screen.getByText(/1 valid rows/i)).toBeInTheDocument();
    fireEvent.change(input,{target:{value:"date,type,amount\n\"2026-10-01,income,20"}});
    expect(screen.getByText(/Malformed CSV quoting/i)).toBeInTheDocument();
    expect(screen.getByRole("button",{name:/Import validated demo entries/i})).toBeDisabled();
  });
});
