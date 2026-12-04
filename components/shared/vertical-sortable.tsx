"use client";
import {createContext,useContext,type ReactNode} from "react";
import {DndContext,PointerSensor,KeyboardSensor,useSensor,useSensors,type Modifier} from "@dnd-kit/core";
import {SortableContext,useSortable,verticalListSortingStrategy,sortableKeyboardCoordinates} from "@dnd-kit/sortable";
import {CSS} from "@dnd-kit/utilities";
import {GripVertical} from "lucide-react";
const vertical:Modifier=({transform})=>({...transform,x:0});
const HandleContext=createContext<ReturnType<typeof useSortable>|null>(null);
export function VerticalSort({ids,onMove,children}:{ids:string[];onMove:(from:number,to:number)=>void;children:ReactNode}){
 const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
 return <DndContext sensors={sensors} modifiers={[vertical]} onDragEnd={({active,over})=>{if(over&&active.id!==over.id){const from=ids.indexOf(String(active.id));const to=ids.indexOf(String(over.id));if(from>=0&&to>=0)onMove(from,to);}}}><SortableContext items={ids} strategy={verticalListSortingStrategy}>{children}</SortableContext></DndContext>;
}
export function VerticalSortItem({id,disabled,children}:{id:string;disabled?:boolean;children:ReactNode}){const sort=useSortable({id,disabled});return <HandleContext.Provider value={sort}><div ref={sort.setNodeRef} style={{transform:CSS.Transform.toString(sort.transform),transition:sort.transition,position:"relative",zIndex:sort.isDragging?10:undefined,opacity:sort.isDragging ? 0.8 : 1}}>{children}</div></HandleContext.Provider>;}
export function VerticalDragHandle({label}:{label:string}){const sort=useContext(HandleContext);return <button type="button" aria-label={label} ref={sort?.setActivatorNodeRef} {...sort?.attributes} {...sort?.listeners} onClick={e=>e.stopPropagation()} className="inline-flex size-8 shrink-0 touch-none items-center justify-center text-gray-400 hover:text-brand-800 cursor-grab active:cursor-grabbing"><GripVertical className="size-4"/></button>;}
