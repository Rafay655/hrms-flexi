import React from "react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,within} from "@testing-library/react";
import Page from "./page";
vi.mock("@/hooks/use-module-visibility",()=>({useModuleScope:()=>({scope:"sample-company:user"})}));
vi.mock("@/components/ui/searchable-select",()=>({default:(props:{id?:string;"aria-label"?:string;value:string;options:{value:string;label:string}[];onChange:(value:string)=>void})=><select id={props.id} aria-label={props["aria-label"]} value={props.value} onChange={event=>props.onChange(event.target.value)}>{props.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>}));
beforeEach(()=>{vi.stubGlobal("ResizeObserver",class{observe(){}unobserve(){}disconnect(){}});});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it("reviews and saves only the sample draft without writing browser storage",()=>{
 const storage=vi.spyOn(localStorage,"setItem");
 render(<Page/>);
 const edit=screen.getByRole("checkbox",{name:"Edit Employee Directory"});
 fireEvent.click(edit);expect(edit).toBeChecked();expect(screen.getByRole("checkbox",{name:"View Employee Directory"})).toBeChecked();
 fireEvent.click(screen.getByRole("button",{name:"Review & save"}));
 const review=screen.getByRole("dialog");expect(within(review).getByText(/Employee Directory \/ Edit/)).toBeInTheDocument();
 fireEvent.click(within(review).getByRole("button",{name:"Save sample access"}));
 expect(screen.getByRole("dialog")).toHaveTextContent("Sample access saved");
 fireEvent.click(screen.getByRole("button",{name:"Done"}));
 expect(screen.getByRole("button",{name:"Review & save"})).toBeDisabled();expect(storage).not.toHaveBeenCalled();
});
it("keeps separate role drafts and clears actions when module access is removed",()=>{
 render(<Page/>);fireEvent.click(screen.getByRole("checkbox",{name:"Edit Employee Directory"}));
 fireEvent.change(screen.getByLabelText("Configure sample role"),{target:{value:"employee"}});
 expect(screen.getByRole("checkbox",{name:"Edit Employee Directory"})).not.toBeChecked();expect(screen.getByRole("checkbox",{name:"Edit Employee Directory"})).toBeDisabled();
 fireEvent.change(screen.getByLabelText("Configure sample role"),{target:{value:"hr-manager"}});
 expect(screen.getByRole("checkbox",{name:"Edit Employee Directory"})).toBeChecked();
 fireEvent.click(screen.getByRole("switch",{name:"Module access"}));
 expect(screen.getByRole("checkbox",{name:"Edit Employee Directory"})).not.toBeChecked();expect(screen.getByRole("checkbox",{name:"Edit Employee Directory"})).toBeDisabled();
});
