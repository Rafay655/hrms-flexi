"use client";

import React, { useEffect, useState } from "react";
import {useQuery} from "@tanstack/react-query";
import {useAppSelector} from "@/store/hooks";
import {hasPermission} from "@/lib/access-control";
import {parseApiError} from "@/lib/api-error";
import {fetchTemplates} from "@/services/templateService";
import {AppLoader} from "@/components/ui/app-loader";
import {ApiErrorState} from "@/components/ui/api-error-state";
import SearchableSelect from "@/components/ui/searchable-select";
import {Popover, PopoverTrigger, PopoverContent} from "@/components/ui/popover";
import {ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions, listingButton} from "@/components/shared/listing-ui";
import {Modal} from "../../connect-central/access/permissions/permission-dialog";
import {format} from "date-fns";
import toast from "react-hot-toast";


import {useEditor, EditorContent, type Editor} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import LinkExtension from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {ChevronDown, RefreshCw, Plus, Mail, MessageSquare, Smartphone, Bell, AlertCircle, SlidersHorizontal, Bold as BoldIcon, Italic as ItalicIcon, Underline as UnderlineIcon, Strikethrough, List, ListOrdered, Link2, Link2Off, Undo2, Redo2, Heading2, Pilcrow, Code2, Quote, Eraser} from "lucide-react";

import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter} from "@/components/ui/dialog";


import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from "@/components/ui/tooltip";
import {cn} from "@/lib/utils";

// Import types and hooks from separate files
import type {Template, TemplateFormData} from "@/types/templates";
import {useTemplate, useCreateTemplate, useUpdateTemplate, useDeleteTemplate, useResetTemplate, useTestTemplate} from "@/hooks/useTemplates";

// ─── Constants ──────────────────────────────────────────────────────────────


const CHANNEL_OPTIONS = [
  { value: "email", label: "Email", icon: Mail, className: "bg-blue-50 text-blue-700 border-blue-200" },
  { value: "sms", label: "SMS", icon: MessageSquare, className: "bg-violet-50 text-violet-700 border-violet-200" },
  { value: "whatsapp", label: "WhatsApp", icon: MessageSquare, className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { value: "in_app", label: "In-App", icon: Bell, className: "bg-amber-50 text-amber-700 border-amber-200" },
  { value: "push", label: "Push", icon: Smartphone, className: "bg-rose-50 text-destructive border-rose-200" },
];

const MODULE_OPTIONS = [
  "connect_central",
  "dms",
  "expense_hub",
  "leave_ease",
  "loan_hub",
  "pay_edge",
  "people_hub",
  "system_flex",
  "time_sync",
];

const MODULE_ACRONYMS = new Set(["dms"]);


const EMPTY_FORM: TemplateFormData = {
  template_key: "",
  module: "",
  channel: "email",
  name: "",
  body_text: "",
  body_html: null,
  subject: null,
  variables: [],
  sample_values: null,
};

function getChannelMeta(channel: string) {
  return CHANNEL_OPTIONS.find((c) => c.value === channel);
}

function moduleLabel(mod: string) {
  return mod
    .split("_")
    .map((w) => (MODULE_ACRONYMS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function Page(){const user=useAppSelector(s=>s.auth.user?.id);const company=useAppSelector(s=>s.auth.company?.id);return <NotifyHub key={`${user}-${company}`} user={user} company={company}/>;}
function NotifyHub({user,company}:{user?:string;company?:string}){
 const grants=useAppSelector(s=>s.auth.permissions);const canView=hasPermission(grants,'view-notify-hub');const canManage=hasPermission(grants,'manage-notify-hub');const [page,setPage]=useState(1);const [size,setSize]=useState(20);const [search,setSearch]=useState('');const [debounced,setDebounced]=useState('');const [module,setModule]=useState('');const [channel,setChannel]=useState('');const [active,setActive]=useState('');const [filtersOpen,setFiltersOpen]=useState(false);const [editor,setEditor]=useState<string|null>(null);const [view,setView]=useState<string|null>(null);const [test,setTest]=useState<string|null>(null);const [target,setTarget]=useState<{row:Template;action:'delete'|'reset'}|null>(null);const [failure,setFailure]=useState<string|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>{setDebounced(search.trim());setPage(1);},350);return()=>clearTimeout(timer);},[search]);
 const filters={...(module?{module}:{}),...(channel?{channel}:{}),...(active?{is_active:active==='active'}:{})};
 const query=useQuery({queryKey:['notify-hub-templates',user,company,page,size,debounced,filters],queryFn:({signal})=>fetchTemplates(page,debounced,size,filters,signal),enabled:canView&&!!user&&!!company,retry:false,gcTime:0});
 const rows:Template[]=query.data?.data??[];const meta=query.data?.meta;const remove=useDeleteTemplate();const reset=useResetTemplate();const busy=remove.isPending||reset.isPending;
 async function confirm(){if(!target||busy||!canManage)return;setFailure(null);try{if(target.action==='delete')await remove.mutate(target.row.uuid);else await reset.mutate(target.row.uuid);setTarget(null);void query.refetch();}catch(error){setFailure(parseApiError(error).message);}}
 function openAction(row:Template,action:'delete'|'reset'){setFailure(null);setTarget({row,action});}
 if(!canView)return <p role="alert" className="p-6 font-sidebar text-sm">You do not have permission to view notification templates.</p>;
 return <TooltipProvider><ListingPage title="Notification templates" search={search} onSearch={setSearch} searchPlaceholder="Search notification templates…"><p className="text-[13px] text-muted-foreground">Manage notification content by module and channel. Company overrides can be reset; system defaults are protected.</p>
 <div className="overflow-hidden border border-border bg-background"><ListingToolbar filters={<><Popover open={filtersOpen} onOpenChange={setFiltersOpen}><PopoverTrigger asChild><Button variant="outline" className={`${listingButton} border-accent bg-accent text-accent-foreground`}><SlidersHorizontal className="size-3.5"/>Filter{module||channel||active?' (active)':''}<ChevronDown className="size-3.5"/></Button></PopoverTrigger><PopoverContent align="start" className="w-80 space-y-4 rounded-none p-4 font-sidebar"><h2 className="text-sm font-semibold">Filter templates</h2><div className="space-y-2"><Label>Module</Label><SearchableSelect aria-label="Template module filter" widthClass="w-full" value={module} allValue="" allLabel="All modules" options={MODULE_OPTIONS.map(value=>({value,label:moduleLabel(value)}))} onChange={value=>{setModule(value);setPage(1);}}/></div><div className="space-y-2"><Label>Channel</Label><SearchableSelect aria-label="Template channel filter" widthClass="w-full" value={channel} allValue="" allLabel="All channels" options={CHANNEL_OPTIONS.map(item=>({value:item.value,label:item.label}))} onChange={value=>{setChannel(value);setPage(1);}}/></div><div className="space-y-2"><Label>Status</Label><SearchableSelect aria-label="Template active filter" widthClass="w-full" value={active} allValue="" allLabel="All statuses" options={[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}]} onChange={value=>{setActive(value);setPage(1);}}/></div><Button variant="outline" className={listingButton} onClick={()=>{setModule('');setChannel('');setActive('');setPage(1);}}>Clear filters</Button></PopoverContent></Popover><Button variant="ghost" size="icon" className="size-8 rounded-none" aria-label="Refresh templates" disabled={query.isFetching||busy} onClick={()=>void query.refetch()}><RefreshCw className="size-3.5"/></Button>{query.isFetching&&!query.isPending&&<AppLoader variant="inline" label="Updating…"/>}</>} actions={canManage?<Button className={listingButton} onClick={()=>setEditor('new')} disabled={busy}><Plus className="size-3.5"/>Create template</Button>:null}/>
 {query.error?<ApiErrorState error={query.error} onRetry={()=>void query.refetch()}/>:<ListingTable rows={rows} rowKey={row=>row.uuid} empty="No notification templates match these filters." loading={query.isPending?<AppLoader label="Loading notification templates…"/>:undefined} columns={[
 {key:'sr',label:'Sr.',className:'w-14',render:(_row,index)=>((meta?.current_page??page)-1)*(meta?.per_page??size)+index+1},
 {key:'name',label:'Template',render:row=><div className="max-w-72"><button className="block max-w-full truncate text-left font-medium hover:underline" title={row.name} onClick={()=>setView(row.uuid)}>{row.name}</button><p className="mt-1 truncate text-xs text-muted-foreground" title={row.template_key}>{row.template_key}</p></div>},
 {key:'module',label:'Module',render:row=>moduleLabel(row.module)},
 {key:'channel',label:'Channel',render:row=>getChannelMeta(row.channel)?.label??row.channel},
 {key:'scope',label:'Scope',render:row=>row.company_id==null?'System default':'Company override'},
 {key:'status',label:'Status',render:row=><span className={`inline-block border px-2 py-1 text-xs ${row.is_active?'border-primary/20 bg-primary/5 text-primary':'border-border bg-muted/50 text-muted-foreground'}`}>{row.is_active?'Active':'Inactive'}</span>},
 {key:'version',label:'Version',render:row=>`v${row.version}`},
 {key:'actions',label:'Actions',className:'w-20 text-right',render:row=><ListingActions label={row.name} actions={[{label:'View details',onSelect:()=>setView(row.uuid)},...(canManage?[{label:'Edit template',onSelect:()=>setEditor(row.uuid)},{label:'Send test',onSelect:()=>setTest(row.uuid)},...(row.company_id!=null?[{label:'Reset to default',disabled:busy,onSelect:()=>openAction(row,'reset')}]:[]),{label:'Delete template',disabled:busy||row.company_id==null,onSelect:()=>openAction(row,'delete')}]:[])]}/>}
 ]}/>}
 <ListingPagination page={meta?.current_page??page} pages={Math.max(1,meta?.last_page??1)} total={meta?.total} count={rows.length} size={meta?.per_page??size} onPage={setPage} onSize={value=>{setSize(value);setPage(1);}} disabled={query.isPending||query.isError||busy}/></div>
 {editor&&<TemplateModal open editUuid={editor==='new'?null:editor} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);void query.refetch();}}/>}{view&&<TemplateViewModal uuid={view} onClose={()=>setView(null)}/>}{test&&<TemplateTestModal uuid={test} onClose={()=>setTest(null)}/>}
 {target&&<Modal title={target.action==='delete'?'Delete template?':'Reset to company default?'} description={target.row.name} busy={busy} onClose={()=>setTarget(null)} footer={<><Button variant="outline" disabled={busy} onClick={()=>setTarget(null)}>Cancel</Button><Button disabled={busy} variant={target.action==='delete'?'destructive':'default'} onClick={()=>void confirm()}>{busy?<AppLoader variant="inline" label="Updating…" className="text-inherit"/>:target.action==='delete'?'Confirm delete':'Confirm reset'}</Button></>}><p className="text-sm leading-6 text-muted-foreground">{target.action==='delete'?'Remove this company template? System defaults cannot be deleted.':'Remove this company override and restore the default template content?'}</p>{failure&&<p role="alert" className="text-sm text-destructive">{failure}</p>}</Modal>}
 </ListingPage></TooltipProvider>;
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

const RichTextEditor: React.FC<RichTextEditorProps> = ({ value, onChange, placeholder }) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Underline,
      LinkExtension.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: "noopener noreferrer", class: "text-[#3730a3] underline underline-offset-2" },
      }),
      Placeholder.configure({
        placeholder: placeholder ?? "Write the HTML email body…",
      }),
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none min-h-[180px] px-3.5 py-3 text-sm text-foreground focus:outline-none prose-headings:text-foreground prose-p:my-2 prose-a:text-[#3730a3]",
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      onChange(html === "<p></p>" ? "" : html);
    },
    immediatelyRender: false,
  });

  // Keep editor content in sync when switching templates (e.g. edit -> different row)
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    const next = value || "";
    if (next !== current && !(next === "" && current === "<p></p>")) {
     editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [value, editor]);

  const setLink = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", previousUrl ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  if (!editor) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-border bg-muted">
        <AppLoader variant="inline" label="" className="text-inherit"/>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background focus-within:ring-2 focus-within:ring-ring/20">
      <EditorToolbar editor={editor} onSetLink={setLink} />
      <div className="max-h-[320px] overflow-y-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};

const EditorToolbar: React.FC<{ editor: Editor; onSetLink: () => void }> = ({ editor, onSetLink }) => {
  const buttons: Array<
    | { type: "action"; icon: React.ElementType; label: string; onClick: () => void; isActive?: boolean; disabled?: boolean }
    | { type: "divider" }
  > = [
    { type: "action", icon: Heading2, label: "Heading", onClick: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), isActive: editor.isActive("heading", { level: 2 }) },
    { type: "action", icon: Pilcrow, label: "Paragraph", onClick: () => editor.chain().focus().setParagraph().run(), isActive: editor.isActive("paragraph") },
    { type: "divider" },
    { type: "action", icon: BoldIcon, label: "Bold", onClick: () => editor.chain().focus().toggleBold().run(), isActive: editor.isActive("bold") },
    { type: "action", icon: ItalicIcon, label: "Italic", onClick: () => editor.chain().focus().toggleItalic().run(), isActive: editor.isActive("italic") },
    { type: "action", icon: UnderlineIcon, label: "Underline", onClick: () => editor.chain().focus().toggleUnderline().run(), isActive: editor.isActive("underline") },
    { type: "action", icon: Strikethrough, label: "Strikethrough", onClick: () => editor.chain().focus().toggleStrike().run(), isActive: editor.isActive("strike") },
    { type: "divider" },
    { type: "action", icon: List, label: "Bullet list", onClick: () => editor.chain().focus().toggleBulletList().run(), isActive: editor.isActive("bulletList") },
    { type: "action", icon: ListOrdered, label: "Numbered list", onClick: () => editor.chain().focus().toggleOrderedList().run(), isActive: editor.isActive("orderedList") },
    { type: "action", icon: Quote, label: "Quote", onClick: () => editor.chain().focus().toggleBlockquote().run(), isActive: editor.isActive("blockquote") },
    { type: "action", icon: Code2, label: "Code block", onClick: () => editor.chain().focus().toggleCodeBlock().run(), isActive: editor.isActive("codeBlock") },
    { type: "divider" },
    { type: "action", icon: Link2, label: "Add link", onClick: onSetLink, isActive: editor.isActive("link") },
    { type: "action", icon: Link2Off, label: "Remove link", onClick: () => editor.chain().focus().unsetLink().run(), disabled: !editor.isActive("link") },
    { type: "divider" },
    { type: "action", icon: Eraser, label: "Clear formatting", onClick: () => editor.chain().focus().clearNodes().unsetAllMarks().run() },
    { type: "divider" },
    { type: "action", icon: Undo2, label: "Undo", onClick: () => editor.chain().focus().undo().run(), disabled: !editor.can().undo() },
    { type: "action", icon: Redo2, label: "Redo", onClick: () => editor.chain().focus().redo().run(), disabled: !editor.can().redo() },
  ];

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/60 px-2 py-1.5">
      {buttons.map((btn, i) =>
        btn.type === "divider" ? (
          <div key={`d-${i}`} className="mx-1 h-5 w-px bg-muted" />
        ) : (
          <Tooltip key={btn.label}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={btn.onClick}
                disabled={btn.disabled}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-30",
                  btn.isActive && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                )}
              >
                <btn.icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{btn.label}</TooltipContent>
          </Tooltip>
        )
      )}
    </div>
  );
};

// ─── TemplateModal (Create/Edit) ──────────────────────────────────────────

interface TemplateModalProps {
  open: boolean;
  editUuid: string | null;
  onClose: () => void;
  onSaved: () => void;
}

const TemplateModal: React.FC<TemplateModalProps> = ({ open, editUuid, onClose, onSaved }) => {
  const isEdit = editUuid !== null;
  const [form, setForm] = useState<TemplateFormData>(EMPTY_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);

  const { data: templateDetail, isLoading: isDetailLoading } = useTemplate(editUuid ?? "");
  const { mutate: createMutate, isPending: isCreating } = useCreateTemplate();
  const { mutate: updateMutate, isPending: isUpdating } = useUpdateTemplate();
  const isSaving = isCreating || isUpdating;

  useEffect(() => {
    if (!open) return;
    if (isEdit && templateDetail) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Initialize the template draft from the selected server record.
      setForm({
        template_key: templateDetail.template_key,
        module: templateDetail.module,
        channel: templateDetail.channel,
        name: templateDetail.name,
        body_text: templateDetail.body_text,
        body_html: templateDetail.body_html,
        subject: templateDetail.subject,
        variables: templateDetail.variables ?? [],
        sample_values: templateDetail.sample_values ?? null,
      });
    } else if (!isEdit) {
      setForm(EMPTY_FORM);
    }
    setValidationError(null);
  }, [open, isEdit, templateDetail]);

  const set = <K extends keyof TemplateFormData>(key: K, value: TemplateFormData[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const validate = (): string | null => {
    if (!form.template_key) return "Template key is required.";
    if (!form.module) return "Module is required.";
    if (!form.channel) return "Channel is required.";
    if (!form.name) return "Name is required.";
    if (!form.body_text) return "Body text is required.";
    return null;
  };

  const handleSave = async () => {
    const err = validate();
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);

    const payload = { ...form };

    try{if(isEdit)await updateMutate(editUuid!,payload);else await createMutate(payload);toast.success(isEdit?'Template updated.':'Template created.');onSaved();}catch(error){setValidationError(parseApiError(error).message);}

  };

  const showLoading = isEdit && isDetailLoading;

  return (
    <Dialog open={open} onOpenChange={(o) => {if(!o&&!isSaving)onClose();}}>
      <DialogContent className="max-h-[90dvh] w-full overflow-y-auto rounded-sm border border-border bg-background p-0 font-sidebar shadow-sm sm:max-w-3xl data-[state=open]:animate-none data-[state=closed]:animate-none">
        <DialogHeader className="border-b border-border px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#1E1B4B] to-[#3730a3] text-primary-foreground shadow-sm">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold text-foreground">
                  {isEdit ? "Edit Template" : "New Template"}
                </DialogTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {isEdit ? "Update template details" : "Create a new notification template"}
                </p>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {showLoading ? (
            <DetailLoading />
          ) : (
            <div className="space-y-5">
              {validationError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {validationError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="template-key">Template Key</Label>
                  <Input
                    id="template-key"
                    value={form.template_key}
                    onChange={(e) => set("template_key", e.target.value)}
                    placeholder="e.g. auth.welcome"
                    className="rounded-xl border-border"
                    disabled={isEdit}
                  />
                  <p className="text-xs text-muted-foreground">Unique identifier (e.g. module.event_name)</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="module">Module</Label>
                  <Select value={form.module} onValueChange={(v) => set("module", v)}>
                    <SelectTrigger id="module" className="h-10 w-full rounded-xl border-border">
                      <SelectValue placeholder="Select module" />
                    </SelectTrigger>
                    <SelectContent>
                      {MODULE_OPTIONS.map((mod) => (
                        <SelectItem key={mod} value={mod}>{moduleLabel(mod)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="Human-readable name"
                  className="rounded-xl border-border"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="channel">Channel</Label>
                  <Select value={form.channel} onValueChange={(v) => set("channel", v as TemplateFormData["channel"])}>
                    <SelectTrigger id="channel" className="h-10 w-full rounded-xl border-border">
                      <SelectValue placeholder="Select channel" />
                    </SelectTrigger>
                    <SelectContent>
                      {CHANNEL_OPTIONS.map((ch) => (
                        <SelectItem key={ch.value} value={ch.value}>{ch.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="subject">Subject (for email)</Label>
                  <Input
                    id="subject"
                    value={form.subject ?? ""}
                    onChange={(e) => set("subject", e.target.value || null)}
                    placeholder="Optional subject line"
                    className="rounded-xl border-border"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="body-text">Body Text</Label>
                <Textarea
                  id="body-text"
                  value={form.body_text}
                  onChange={(e) => set("body_text", e.target.value)}
                  placeholder="Template body with {{variables}}"
                  rows={5}
                  className="rounded-xl border-border"
                />
                <p className="text-xs text-muted-foreground">
                  Use <code className="rounded bg-muted px-1 py-0.5 text-xs">{"{{variable}}"}</code> placeholders.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="body-html">Body HTML (optional)</Label>
                <RichTextEditor
                  value={form.body_html ?? ""}
                  onChange={(html) => set("body_html", html || null)}
                  placeholder="HTML version (for email)"
                />
                <p className="text-xs text-muted-foreground">
                  Rich formatting for the email version. Use <code className="rounded bg-muted px-1 py-0.5 text-xs">{"{{variable}}"}</code> placeholders here too.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="variables">Variables (comma-separated)</Label>
                <Input
                  id="variables"
                  value={form.variables.join(", ")}
                  onChange={(e) => set("variables", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
                  placeholder="e.g. user_name, reset_url"
                  className="rounded-xl border-border"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sample-values">Sample Values (JSON)</Label>
                <Textarea
                  id="sample-values"
                  value={form.sample_values ? JSON.stringify(form.sample_values, null, 2) : ""}
                  onChange={(e) => {
                    try {
                      const parsed = e.target.value ? JSON.parse(e.target.value) : null;
                      set("sample_values", parsed);
                    } catch {
                      // ignore invalid JSON
                    }
                  }}
                  placeholder='{"user_name": "John", "reset_url": "https://..."}'
                  rows={3}
                  className="rounded-xl border-border font-mono text-sm"
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 border-t border-border bg-background px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving} className="rounded-xl border-border">
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isSaving || showLoading}
            className="rounded-xl bg-gradient-to-r from-[#1E1B4B] to-[#2d2a6e] text-primary-foreground shadow-md transition-shadow hover:shadow-lg"
          >
            {isSaving ? (
              <>
                <AppLoader variant="inline" label="" className="text-inherit"/>
                Saving…
              </>
            ) : isEdit ? (
              "Update"
            ) : (
              "Create"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ─── TemplateViewModal ──────────────────────────────────────────────────────

interface TemplateViewModalProps {
  uuid: string | null;
  onClose: () => void;
}

const TemplateViewModal: React.FC<TemplateViewModalProps> = ({ uuid, onClose }) => {
  const { data: template, isLoading } = useTemplate(uuid ?? "");

  if (!uuid) return null;

  return (
    <Dialog open={!!uuid} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] w-full overflow-y-auto rounded-sm border border-border bg-background p-0 font-sidebar shadow-sm sm:max-w-3xl data-[state=open]:animate-none data-[state=closed]:animate-none">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base font-semibold text-primary">Template Details</DialogTitle>
        </DialogHeader>

        {isLoading || !template ? (
          <DetailLoading />
        ) : (
          <div className="space-y-5 px-6 py-5">
            <div className="flex flex-wrap gap-2">
              <Badge className={cn("border text-xs font-medium", getChannelMeta(template.channel)?.className)}>
                {getChannelMeta(template.channel)?.label ?? template.channel}
              </Badge>
              <Badge
                className={cn(
                  "border text-xs font-medium",
                  template.is_active
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-gray-100 text-gray-500 border-gray-200"
                )}
              >
                {template.is_active ? "Active" : "Inactive"}
              </Badge>
              {template.company_id === null && (
                <Badge variant="outline" className="text-xs">System Default</Badge>
              )}
              <Badge variant="outline" className="text-xs">v{template.version}</Badge>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-primary">{template.name}</h3>
              <p className="text-sm text-muted-foreground">Key: {template.template_key}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <h4 className="text-xs font-medium text-muted-foreground">Module</h4>
                <p className="text-sm text-foreground">{moduleLabel(template.module)}</p>
              </div>
              <div>
                <h4 className="text-xs font-medium text-muted-foreground">Channel</h4>
                <p className="text-sm text-foreground">{template.channel}</p>
              </div>
              {template.subject && (
                <div className="col-span-2">
                  <h4 className="text-xs font-medium text-muted-foreground">Subject</h4>
                  <p className="text-sm text-foreground">{template.subject}</p>
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-medium text-muted-foreground">Body Text</h4>
              <div className="mt-1 rounded-lg bg-muted p-3 font-mono text-sm whitespace-pre-wrap">
                {template.body_text}
              </div>
            </div>

            {template.body_html && (
              <div>
                <h4 className="text-xs font-medium text-muted-foreground">Body HTML</h4>
                <div
                  className="prose prose-sm mt-1 max-w-none rounded-lg border border-border bg-background p-3"
                  data-table-layout="custom"
            dangerouslySetInnerHTML={{ __html: template.body_html }}
                />
              </div>
            )}

            {template.variables.length > 0 && (
              <div>
                <h4 className="text-xs font-medium text-muted-foreground">Variables</h4>
                <div className="flex flex-wrap gap-1 mt-1">
                  {template.variables.map((v) => (
                    <Badge key={v} variant="outline" className="text-xs bg-indigo-50">
                      {v}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {template.sample_values && (
              <div>
                <h4 className="text-xs font-medium text-muted-foreground">Sample Values</h4>
                <pre className="mt-1 rounded-lg bg-muted p-3 font-mono text-sm">
                  {JSON.stringify(template.sample_values, null, 2)}
                </pre>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 text-xs text-muted-foreground">
              <div>Created: {format(new Date(template.created_at), "PPpp")}</div>
              <div>Updated: {format(new Date(template.updated_at), "PPpp")}</div>
            </div>
          </div>
        )}

        <DialogFooter className="border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ─── TemplateTestModal ──────────────────────────────────────────────────────

interface TemplateTestModalProps {
  uuid: string | null;
  onClose: () => void;
}

const TemplateTestModal: React.FC<TemplateTestModalProps> = ({ uuid, onClose }) => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { mutate: testMutate, isPending } = useTestTemplate();

  if (!uuid) return null;

  const handleSend = async () => {
    if (!email) {
      setError("Recipient email is required.");
      return;
    }
    setError(null);
    try{await testMutate(uuid,email.trim());toast.success('Test notification queued.');onClose();}catch(error){setError(parseApiError(error).message);}

  };

  return (
    <Dialog open={!!uuid} onOpenChange={(o) => {if(!o&&!isPending)onClose();}}>
      <DialogContent className="sm:max-w-md rounded-sm font-sidebar data-[state=open]:animate-none data-[state=closed]:animate-none">
        <DialogHeader>
          <DialogTitle>Send Test Notification</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Enter an email address to receive a test notification using this template.
          </p>
          <Input
            type="email"
            placeholder="recipient@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={cn(error && "border-red-500")}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={handleSend} disabled={isPending} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {isPending ? (
              <>
                <AppLoader variant="inline" label="" className="text-inherit"/>
                Sending…
              </>
            ) : (
              "Send"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ─── ConfirmActionDialog ────────────────────────────────────────────────────

const DetailLoading:React.FC=()=> <AppLoader label="Loading template…"/>;
