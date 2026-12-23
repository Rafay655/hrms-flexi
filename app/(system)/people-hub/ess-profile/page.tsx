"use client";
import { useState, type ReactNode } from "react";
import { Tabs,TabsList,TabsTrigger,TabsContent } from "@/components/ui/tabs";
import { ProfileAssignedAssets } from "@/components/people-hub/profile-assigned-assets";
import { EmployeeOverviewInsights } from "@/components/people-hub/employee-overview-insights";
import { EmployeeModuleSummary,employeeModuleTabs } from "@/components/people-hub/employee-module-summary";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import toast from "react-hot-toast";
import { Pencil, LockKeyhole, Download, RefreshCw, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmployeeAvatar } from "@/components/people-hub/employee-avatar";
import { AppLoader } from "@/components/ui/app-loader";
import { ApiErrorState } from "@/components/ui/api-error-state";
import {
  Modal,
  Pager,
  Table,
  cell,
  Status,
} from "@/components/shared/directory-ui";
import { useAppSelector } from "@/store/hooks";
import { usePermissions } from "@/hooks/use-permissions";
import { essProfileService } from "@/services/ess-profile.service";
import { parseApiError } from "@/lib/api-error";
import type { EssField, EssMeta, EssRequest } from "@/types/ess-profile";


function ProfileAccordion({id,title,description,open,onToggle,children}:{id:string;title:string;description?:string|null;open:boolean;onToggle:()=>void;children:ReactNode}){
  return <section id={`profile-section-${id}`} className="scroll-mt-24 overflow-hidden rounded-sm border border-border bg-background"><h3><button type="button" id={`profile-heading-${id}`} aria-expanded={open} aria-controls={`profile-content-${id}`} onClick={onToggle} className="flex w-full items-center justify-between gap-4 bg-primary/[0.025] px-4 py-4 text-left transition-colors hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><span><span className="block text-sm font-semibold text-primary">{title}</span>{description&&<span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">{description}</span>}</span><ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none ${open?'rotate-180':''}`}/></button></h3>{open&&<div id={`profile-content-${id}`} role="region" aria-labelledby={`profile-heading-${id}`} className="border-t border-border">{children}</div>}</section>;
}

export default function ESSProfilePage() {
  const company = useAppSelector((state) => state.auth.company?.id);
  const user = useAppSelector((state) => state.auth.user?.id);
  return <Profile key={`${company}-${user}`} company={company} user={user} />;
}
function Profile({ company, user }: { company?: string; user?: string }) {
  const sessionPhoto = useAppSelector(state => state.auth.user?.avatar);
  const client = useQueryClient();
  const { canVisit } = usePermissions();
  const service = essProfileService;
  const prefix = ["ess-profile", company, user];
  const [profileTab,setProfileTab]=useState("overview");
  const [openSections,setOpenSections]=useState<string[]>(["employment","contact"]);
  const toggleSection=(id:string)=>setOpenSections(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);
  function openSection(id:string){setProfileTab("overview");setOpenSections(current=>current.includes(id)?current:[...current,id]);requestAnimationFrame(()=>document.getElementById(`profile-section-${id}`)?.scrollIntoView({block:"nearest"}));}
  const [showAllIncomplete, setShowAllIncomplete] = useState(false);
  const [editing, setEditing] = useState<EssField | null>(null);
  const [cancelling, setCancelling] = useState<EssRequest | null>(null);
  const [requestPage, setRequestPage] = useState(1);
  const [documentPage, setDocumentPage] = useState(1);
  const [documentSearch,setDocumentSearch]=useState("");
  const [documentCategory,setDocumentCategory]=useState("");
  const [documentStatus,setDocumentStatus]=useState("");
  const [status, setStatus] = useState("");
  const profile = useQuery({
    queryKey: [...prefix, "profile"],
    queryFn: ({ signal }) => service.profile(signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const history = useQuery({
    queryKey: [...prefix, "requests", requestPage, status],
    queryFn: ({ signal }) =>
      service.requests(
        { page: requestPage, per_page: 15, status: status || undefined },
        signal,
      ),
    enabled: profileTab === "requests" || (profileTab === "overview" && openSections.includes("requests")),
    retry: false,
    gcTime: 0,
  });
  const documents = useQuery({
    queryKey: [...prefix, "documents", documentPage,documentSearch,documentCategory,documentStatus],
    queryFn: ({ signal }) =>
      service.documents({ page: documentPage, per_page: 15,search:documentSearch||undefined,category:documentCategory||undefined,status:documentStatus||undefined }, signal),
    enabled:
      (profileTab === "documents" || (profileTab === "overview" && openSections.includes("documents"))) &&
      profile.data?.capabilities.can_view_documents === true,
    retry: false,
    gcTime: 0,
  });
  async function refresh() {
    await client.invalidateQueries({ queryKey: prefix });
  }
  const download = useMutation({
    mutationFn: async ({ uuid, name }: { uuid: string; name: string }) => {
      const document=await service.document(uuid);
      if (!(document.can_download ?? document.can_view)) throw new Error('This document is unavailable for download.');
      return service.download(uuid,document.file_name??name);
    },
    onSuccess: ({ blob, filename }) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: async (error) => {
      let issue: unknown = error;
      const response = (
        error as { response?: { data?: unknown; status?: number } }
      )?.response;
      if (response?.data instanceof Blob) {
        try {
          issue = {
            response: {
              ...response,
              data: JSON.parse(await response.data.text()),
            },
          };
        } catch {}
      }
      toast.error(parseApiError(issue).message);
    },
  });
  if (profile.isPending) return <AppLoader label="Loading your profile…" />;
  if (profile.error)
    return (
      <ApiErrorState
        error={profile.error}
        onRetry={() => void profile.refetch()}
      />
    );
  const data = profile.data;
  if (!data)
    return (
      <p className="border bg-white p-8">
        No linked employee profile is available.
      </p>
    );
  const employee = data.employee;
  const name = employee.name;
  const sections = data.sections;
  const detailTabs=[...sections.map(section=>({id:section.id,label:section.title})),...(data.capabilities.can_view_documents?[{id:"documents",label:"Documents"}]:[]),{id:"requests",label:"Change Requests"}];
  const editable = (field: EssField) =>
    data.capabilities.can_request_change &&
    field.can_request_change &&
    ["text", "email", "phone", "textarea"].includes(field.type) &&
    !field.pending_request_uuid &&
    !field.sensitive;
  return (
    <div className="space-y-5 font-sidebar">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">My profile</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Manage your profile, documents and correction requests.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void refresh()}
          disabled={profile.isFetching}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </header>
      <section className="rounded-sm border-t-4 border border-t-brand-800 bg-gradient-to-r from-[#322E53]/[0.05] via-white to-[#EEC293]/15 p-5">
        <div className="flex flex-wrap items-center gap-4">
          <EmployeeAvatar key={employee.uuid} name={name} photo={employee.avatar_url} sessionPhoto={sessionPhoto} className="h-14 w-14" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-brand-900">{name}</h2>
            <p className="mt-1 text-sm text-gray-600">
              {employee.designation?.name || "Not provided"} ·{" "}
              {employee.department?.name || "Not provided"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {employee.employee_code} ·{" "}
              {employee.branch?.name || "Branch not provided"}
            </p>
          </div>
          <div className="space-y-2 text-xs text-gray-500">
            <Status value={employee.employment_status} />
            <p>{employee.official_email || "Email not provided"}</p>
            <p>Joined {employee.joining_date || "—"}</p>
          </div>
        </div>
      </section>
      <Tabs value={profileTab} onValueChange={setProfileTab} className="gap-5">
        <div className="overflow-x-auto border-b border-border bg-background"><TabsList aria-label="Employee profile modules" className="h-auto min-w-max justify-start gap-1 rounded-none bg-transparent p-0"><TabsTrigger value="overview" className="h-11 rounded-none border-0 border-b-2 border-transparent px-4 text-xs font-medium shadow-none data-[state=active]:border-primary data-[state=active]:bg-gradient-to-b data-[state=active]:from-primary/[0.035] data-[state=active]:to-accent/15 data-[state=active]:text-primary data-[state=active]:shadow-none">Overview</TabsTrigger>{detailTabs.map(tab=><TabsTrigger key={tab.id} value={tab.id} className="h-11 rounded-none border-b-2 border-transparent px-4 text-xs data-[state=active]:border-primary">{tab.label}</TabsTrigger>)}<TabsTrigger value="assets" className="h-11 rounded-none border-b-2 border-transparent px-4 text-xs data-[state=active]:border-primary">Assigned assets</TabsTrigger>{employeeModuleTabs.map(item=><TabsTrigger key={item.id} value={item.id} className="h-11 gap-2 rounded-none border-0 border-b-2 border-transparent px-4 text-xs font-medium shadow-none data-[state=active]:border-primary data-[state=active]:bg-gradient-to-b data-[state=active]:from-primary/[0.035] data-[state=active]:to-accent/15 data-[state=active]:text-primary data-[state=active]:shadow-none"><item.icon className="size-3.5"/>{item.label}</TabsTrigger>)}</TabsList></div>
        <TabsContent value="assets" className="mt-0 outline-none"><ProfileAssignedAssets assets={data.assets}/></TabsContent><TabsContent value={detailTabs.some(tab=>tab.id===profileTab)?profileTab:"overview"} className="mt-0 outline-none"><div className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <section className="rounded-sm border border-[#322E53]/10 bg-[#322E53]/[0.025] p-4">
            <h3 className="text-xs font-semibold">
              Profile completeness{" "}
              <span className="float-right text-brand-800">
                {data.completion.percentage}%
              </span>
            </h3>
            <div
              role="progressbar"
              aria-label="Profile completeness"
              aria-valuenow={data.completion.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-3 h-1.5 bg-brand-100"
            >
              <div
                className="h-full bg-brand-800"
                style={{
                  width: `${Math.max(0, Math.min(100, data.completion.percentage))}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[11px] text-gray-500">
              {data.completion.completed} of {data.completion.total} fields
              completed
            </p>
            <div id="profile-incomplete-fields">
            {(showAllIncomplete ? data.completion.missing_fields : data.completion.missing_fields.slice(0, 4)).map((field) => (
              <button
                key={field.field_key}
                onClick={() => openSection(field.section_id)}
                className="mt-3 block text-left text-xs leading-5 text-primary transition-colors hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                Complete {field.label}
              </button>
            ))}
            </div>
            {data.completion.missing_fields.length > 4 && (
              <button
                type="button"
                aria-expanded={showAllIncomplete}
                aria-controls="profile-incomplete-fields"
                onClick={() => setShowAllIncomplete(value => !value)}
                className="mt-4 w-full border-t border-border pt-3 text-left text-xs font-medium text-primary hover:underline"
              >
                {showAllIncomplete ? "Show less" : `Show ${data.completion.missing_fields.length - 4} more fields`}
              </button>
            )}
          </section>
          <section className="space-y-3 rounded-sm border border-[#EEC293]/40 bg-[#EEC293]/[0.08] p-4">
            <h3 className="text-xs font-semibold">Your workspace</h3>
            {[
              { label: "My attendance", href: "/time-sync/my-timelines" },
              { label: "My schedule", href: "/time-sync/my-schedule" },
              { label: "Leave balances", href: "/leave-ease/my-balance" },
              { label: "Leave requests", href: "/leave-ease/my-requests" },
            ]
              .filter((link) => canVisit(link.href))
              .map((link) => (
                <Link
                  key={link.href}
                  className="block text-xs text-gray-600 hover:text-brand-800"
                  href={link.href}
                >
                  {link.label}
                </Link>
              ))}
          </section>
          <p className="px-1 text-[11px] leading-5 text-gray-500">
            HR reviews corrections before your official record changes.
          </p>
        </aside>
        <div className="min-w-0 space-y-4">
          <div><h2 className="text-base font-semibold text-primary">Overview</h2><p className="mt-1 text-xs text-muted-foreground">Expand a section to view your details, documents or change requests.</p></div>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  [
                    "Reporting manager",
                    employee.reporting_manager?.name || "Not provided",
                  ],
                  [
                    "Employment",
                    employee.employment_type?.name || "Not provided",
                  ],
                  [
                    "Documents",
                    `${data.documents_summary?.verified ?? 0} verified · ${data.documents_summary?.missing ?? 0} missing`,
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="border border-[#322E53]/10 border-l-2 border-l-[#EEC293] bg-white p-4">
                    <p className="text-[11px] text-gray-500">{label}</p>
                    <p className="mt-2 text-sm font-medium">{value}</p>
                  </div>
                ))}
              </div>

          {profileTab === "overview" && <EmployeeOverviewInsights/>}
          {sections.filter(section=>profileTab === "overview" || section.id === profileTab).map((section) => (
            <ProfileAccordion key={section.id} id={section.id} title={section.title} description={section.description} open={profileTab === section.id || openSections.includes(section.id)} onToggle={()=>toggleSection(section.id)}>
              <dl className="grid sm:grid-cols-2">
                {section.fields.map((field) => (
                  <div
                    key={field.field_key}
                    className="flex justify-between gap-3 border-b border-gray-100 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <dt className="flex items-center gap-1.5 text-[11px] text-gray-500">
                        {field.label}
                        {field.sensitive && (
                          <LockKeyhole
                            className="h-3 w-3"
                            aria-label="Protected value"
                          />
                        )}
                      </dt>
                      <dd className="mt-1 break-words text-[13px]">
                        {field.display_value ??
                          (field.sensitive
                            ? "Protected"
                            : field.value === null
                              ? "Not provided"
                              : String(field.value))}
                      </dd>
                      {field.pending_request_uuid && (
                        <p className="mt-1 text-[10px] text-amber-700">
                          Change pending review
                        </p>
                      )}
                    </div>
                    {editable(field) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        aria-label={`Request change to ${field.label}`}
                        onClick={() => setEditing(field)}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                ))}
              </dl>
            </ProfileAccordion>
          ))}
          {(profileTab === "overview" || profileTab === "requests") && <ProfileAccordion id="requests" title="Change requests" description="Track corrections submitted for HR review." open={profileTab === "requests" || openSections.includes("requests")} onToggle={()=>toggleSection("requests")}>
            <section className="bg-background">
              <div className="flex items-center justify-between border-b p-4">
                <h3 className="text-sm font-semibold">
                  Filter requests
                </h3>
                <select
                  aria-label="Request status"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setRequestPage(1);
                  }}
                  className="border px-2 py-1 text-xs"
                >
                  {["", "pending", "approved", "rejected", "cancelled"].map(
                    (value) => (
                      <option key={value} value={value}>
                        {value || "All statuses"}
                      </option>
                    ),
                  )}
                </select>
              </div>
              {history.isPending ? (
                <AppLoader label="Loading change requests…" />
              ) : history.error ? (
                <ApiErrorState
                  error={history.error}
                  onRetry={() => void history.refetch()}
                />
              ) : (
                <>
                  <ul className="divide-y">
                    {history.data?.rows.map((row) => (
                      <li key={row.uuid} className="space-y-2 p-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium">
                            {row.field_label}
                          </h4>
                          <Status value={row.status} />
                        </div>
                        <p className="break-words text-xs text-gray-600">
                          {row.previous_display_value ?? "Not provided"} →{" "}
                          {row.requested_display_value ?? "Not provided"}
                        </p>
                        <p className="text-xs text-gray-500">{row.reason}</p>
                        <p className="text-[11px] text-gray-400">
                          Submitted {row.submitted_at}
                        </p>
                        {row.decision_note && (
                          <p className="text-xs text-gray-600">
                            Decision: {row.decision_note}
                          </p>
                        )}
                        {row.approval_history && <div className="space-y-1 border-l-2 border-primary/20 pl-3 text-xs text-muted-foreground"><p>Applied: {row.approval_history.applied_previous_value??"Not provided"} → {row.approval_history.applied_value??"Not provided"}</p><p>{row.approval_history.reconciled?"Reconciled approval":"Approved"} · Reviewer #{row.approval_history.decided_by} · {row.approval_history.decided_at}</p>{row.approval_history.decision_note&&<p>{row.approval_history.decision_note}</p>}</div>}
                        {row.can_cancel &&
                                                row.status === "pending" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setCancelling(row)}
                            >
                              Cancel request
                            </Button>
                          )}
                      </li>
                    ))}
                  </ul>
                  {!history.data?.rows.length && (
                    <p className="p-10 text-center text-sm text-gray-500">
                      No change requests found.
                    </p>
                  )}
                  {history.data && (
                    <ListPager
                      meta={history.data.meta}
                      onPage={setRequestPage}
                    />
                  )}
                </>
              )}
            </section>
          </ProfileAccordion>}
          {(profileTab === "overview" || profileTab === "documents") && data.capabilities.can_view_documents && (
            <ProfileAccordion id="documents" title="Documents" description="View available employee documents and outstanding requirements." open={profileTab === "documents" || openSections.includes("documents")} onToggle={()=>toggleSection("documents")}>
            <section className="bg-background">
              <div className="flex flex-wrap gap-3 border-b border-border p-4"><Input aria-label="Search your documents" placeholder="Search documents…" value={documentSearch} onChange={event=>{setDocumentSearch(event.target.value);setDocumentPage(1);}}/>{([{label:"Category",value:documentCategory,set:setDocumentCategory,options:documents.data?.filters?.categories},{label:"Document status",value:documentStatus,set:setDocumentStatus,options:documents.data?.filters?.statuses}]).map(filter=><label key={filter.label} className="text-xs text-muted-foreground">{filter.label}<select aria-label={filter.label} className="ml-2 h-8 rounded-none border border-border bg-background px-2 text-foreground" value={filter.value} onChange={event=>{filter.set(event.target.value);setDocumentPage(1);}}><option value="">All</option>{(filter.options??[]).map(option=>{const entry=typeof option === "string"?{value:option,label:option}:option as {value?:string;key?:string;label?:string;name?:string};const value=entry.value??entry.key;return value?<option key={value} value={value}>{entry.label??entry.name??value}</option>:null;})}</select></label>)}</div>
              {documents.isPending ? (
                <AppLoader label="Loading documents…" />
              ) : documents.error ? (
                <ApiErrorState
                  error={documents.error}
                  onRetry={() => void documents.refetch()}
                />
              ) : (
                <>
                  {!!documents.data?.requirements?.length&&<div className="space-y-2 border-b border-border p-4"><h4 className="text-sm font-medium">Outstanding requirements</h4>{documents.data.requirements.map(item=><p key={item.requirement_key??item.name} className="text-xs text-muted-foreground">{item.name} · Missing</p>)}</div>}
                  <Table
                    headers={[
                      "Document",
                      "Category",
                      "Uploaded",
                      "Status",
                      "Actions",
                    ]}
                    empty={!documents.data?.rows.length}
                  >
                    {documents.data?.rows.map((item, index) => (
                      <tr key={item.uuid ?? item.requirement_key ?? index}>
                        <td className={cell}>{item.name}{item.requires_signature&&<p className="mt-1 text-xs text-muted-foreground">Signature required</p>}</td>
                        <td className={cell}>{item.category}</td>
                        <td className={cell}>{item.uploaded_at ?? "—"}</td>
                        <td className={cell}>
                          <Status value={item.status} />
                        </td>
                        <td className={cell}>
                          {(item.can_download ?? item.can_view) && item.uuid && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={download.isPending}
                              onClick={() => download.mutate({ uuid: item.uuid!, name: item.name })}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </Table>
                  {documents.data && (
                    <ListPager
                      meta={documents.data.meta}
                      onPage={setDocumentPage}
                    />
                  )}
                </>
              )}
            </section>
            </ProfileAccordion>
          )}
        </div>
      </div></TabsContent>
        {employeeModuleTabs.map(item=><TabsContent key={item.id} value={item.id} className="mt-0 outline-none">{item.id === "ams" ? <ProfileAssignedAssets assets={data.assets}/> : <EmployeeModuleSummary module={item.id} employeeName={name}/>}</TabsContent>)}
      </Tabs>
      {editing && (
        <Correction
          service={service}
          key={editing.field_key}
          field={editing}
          onClose={() => setEditing(null)}
          onRefresh={refresh}
          onSaved={() => {
            setEditing(null);
            openSection("requests");
            setRequestPage(1);
          }}
        />
      )}
      {cancelling && (
        <Cancellation
          service={service}
          request={cancelling}
          onClose={() => setCancelling(null)}
          onRefresh={refresh}
        />
      )}
    </div>
  );
}
function ListPager({
  meta,
  onPage,
}: {
  meta: EssMeta;
  onPage: (page: number) => void;
}) {
  return (
    <Pager
      state={{
        page: meta.current_page,
        pages: Math.max(1, meta.last_page),
        size: meta.per_page,
        total: meta.total,
        first: meta.total ? (meta.current_page - 1) * meta.per_page + 1 : 0,
        last: Math.min(meta.total, meta.current_page * meta.per_page),
        setPage: onPage,
        setSize: () => {},
      }}
    />
  );
}
function Correction({
  service,
  field,
  onClose,
  onRefresh,
  onSaved,
}: {
  service: typeof essProfileService;
  field: EssField;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(
    field.value === null ? "" : String(field.value),
  );
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [conflict, setConflict] = useState(false);
  const mutation = useMutation({
    mutationFn: () =>
      service.submit({
        field_key: field.field_key,
        requested_value: value.trim() || null,
        reason: reason.trim(),
      }),
    retry: false,
    onSuccess: async () => {
      await onRefresh();
      toast.success("Profile change request submitted");
      onSaved();
    },
    onError: async (error) => {
      const parsed = parseApiError(error);
      setErrors(parsed.fieldErrors);
      if (parsed.status === 409) {
        setConflict(true);
        await onRefresh();
      }
    },
  });
  function submit() {
    if (mutation.isPending || conflict) return;
    const next: Record<string, string[]> = {};
    if (field.required && !value.trim())
      next.requested_value = ["Enter a new value."];
    if (value.trim() === (field.value === null ? "" : String(field.value)))
      next.requested_value = ["Enter a different value."];
    if (value.trim() && field.validation?.min_length !== undefined && value.trim().length < field.validation.min_length)
      next.requested_value = [`Enter at least ${field.validation.min_length} characters.`];
    if (value.trim() && field.validation?.exact_length !== undefined && value.trim().length !== field.validation.exact_length)
      next.requested_value = [`Enter exactly ${field.validation.exact_length} characters.`];
    if (value.trim().length > (field.validation?.max_length ?? 5000))
      next.requested_value = ["The value is too long."];
    if (reason.trim().length < 3 || reason.trim().length > 1000)
      next.reason = ["Enter a reason between 3 and 1,000 characters."];
    setErrors(next);
    if (!Object.keys(next).length) mutation.mutate();
  }
  return (
    <Modal
      title="Request a profile change"
      description={field.label}
      onClose={onClose}
      busy={mutation.isPending}
      footer={
        <>
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="ess-correction"
            disabled={mutation.isPending || conflict}
          >
            {mutation.isPending ? "Submitting…" : "Submit request"}
          </Button>
        </>
      }
    >
      <form
        id="ess-correction"
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div>
          <Label htmlFor="ess-value">
            New {field.label} {field.required ? "*" : ""}
          </Label>
          {field.type === "textarea" ? (
            <Textarea
              id="ess-value"
              value={value}
              disabled={mutation.isPending}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={!!errors.requested_value}
            />
          ) : (
            <Input
              id="ess-value"
              value={value}
              disabled={mutation.isPending}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={!!errors.requested_value}
            />
          )}
          <FieldErrors rows={errors.requested_value} />
          <FieldErrors rows={errors.field_key} />
        </div>
        <div>
          <Label htmlFor="ess-reason">Reason *</Label>
          <Textarea
            id="ess-reason"
            value={reason}
            maxLength={1000}
            disabled={mutation.isPending}
            onChange={(event) => setReason(event.target.value)}
            aria-invalid={!!errors.reason}
          />
          <FieldErrors rows={errors.reason} />
        </div>
      </form>
      {mutation.error && (
        <p role="alert" className="text-xs text-rose-600">
          {parseApiError(mutation.error).message}
        </p>
      )}
      {conflict && (
        <p className="text-xs text-amber-700">
          The profile was refreshed. Close this dialog and review the latest
          field status before trying again.
        </p>
      )}
    </Modal>
  );
}
function FieldErrors({ rows }: { rows?: string[] }) {
  return rows?.length ? (
    <p role="alert" className="mt-1 text-xs text-rose-600">
      {rows.join(" ")}
    </p>
  ) : null;
}
function Cancellation({
  service,
  request,
  onClose,
  onRefresh,
}: {
  service: typeof essProfileService;
  request: EssRequest;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [conflict, setConflict] = useState(false);
  const mutation = useMutation({
    mutationFn: () => service.cancel(request.uuid, reason.trim() || undefined),
    retry: false,
    onSuccess: async () => {
      await onRefresh();
      toast.success("Request cancelled");
      onClose();
    },
    onError: async (error) => {
      if (parseApiError(error).status === 409) {
        setConflict(true);
        await onRefresh();
      }
    },
  });
  return (
    <Modal
      title="Cancel profile change?"
      description={request.field_label}
      onClose={onClose}
      busy={mutation.isPending}
      footer={
        <>
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Keep request
          </Button>
          <Button
            disabled={mutation.isPending || conflict}
            onClick={() => {
              if (!mutation.isPending) mutation.mutate();
            }}
          >
            Cancel request
          </Button>
        </>
      }
    >
      <Label htmlFor="ess-cancel-reason">Reason (optional)</Label>
      <Textarea
        id="ess-cancel-reason"
        maxLength={1000}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        disabled={mutation.isPending}
      />
      {mutation.error && <ApiErrorState error={mutation.error} />}
    </Modal>
  );
}
