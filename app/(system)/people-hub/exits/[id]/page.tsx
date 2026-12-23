"use client";

import { useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";
import { listingButton } from "@/components/shared/listing-ui";
import { ExitEvidence } from "@/components/exit-evidence";
import { parseApiError } from "@/lib/api-error";
import { exitLabel } from "@/services/ess-exit.service";
import { useModuleScope } from "@/hooks/use-module-visibility";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAppSelector } from "@/store/hooks";
import { peopleHubExitService } from "@/services/people-hub-exit.service";
import { ClearanceStatusBadge } from "./_components/ClearanceStatusBadge";

function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function ExitDetailPage() {
  const params = useParams<{ id: string }>();
  const exitId = params.id;
  const { scope } = useModuleScope();
  return <ExitDetail key={JSON.stringify([scope, exitId])} exitId={exitId} scope={scope} />;
}

function ExitDetail({exitId,scope}:{exitId:string;scope:string}) {
  const permissions = useAppSelector((state) => state.auth.permissions ?? state.auth.user?.permissions ?? []);
  const canViewClearance =
    permissions.includes("view-exit-clearance") || permissions.includes("manage-exit-clearance");
  const canManageClearance = permissions.includes("manage-exit-clearance");

  const queryClient = useQueryClient();
  const [signOffTarget, setSignOffTarget] = useState<string | null>(null);
  const [signOffRemarks, setSignOffRemarks] = useState("");
  const [waiveTarget, setWaiveTarget] = useState<string | null>(null);
  const [waiveReason, setWaiveReason] = useState("");
  const [recheckOutcomeBanner, setRecheckOutcomeBanner] = useState<string | null>(null);

  const invalidateExitAndClearance = () => {
    queryClient.invalidateQueries({ queryKey: ["people-hub", "exits", exitId, scope] });
    queryClient.invalidateQueries({ queryKey: ["people-hub", "exits", exitId, scope, "clearance"] });
  };

  const signOffMutation = useMutation({
    mutationFn: (clearanceId: string) => peopleHubExitService.signOffClearance(exitId, clearanceId, signOffRemarks || undefined),
    onSuccess: () => {
      toast.success("Clearance item signed off.");
      setSignOffTarget(null);
      setSignOffRemarks("");
      invalidateExitAndClearance();
    },
    onError: () => {
      invalidateExitAndClearance();
    },
  });

  const waiveMutation = useMutation({
    mutationFn: (clearanceId: string) => peopleHubExitService.waiveClearance(exitId, clearanceId, waiveReason),
    onSuccess: () => {
      toast.success("Clearance item waived.");
      setWaiveTarget(null);
      setWaiveReason("");
      invalidateExitAndClearance();
    },
    onError: () => {
      invalidateExitAndClearance();
    },
  });

  const recheckMutation = useMutation({
    mutationFn: () => peopleHubExitService.recheckClearance(exitId),
    onMutate: () => {
      setRecheckOutcomeBanner(null);
    },
    onSuccess: (result) => {
      if (result.outcome === "cleared") toast.success("Exit cleared.");
      else if (result.outcome === "already_cleared") toast.info("This exit was already cleared.");
      else if (result.outcome === "blocked_assets") toast.warning("Assets are still outstanding.");
      else if (result.outcome === "pending_checklist") toast.warning("Checklist items are still pending — AMS was not checked.");
      else if (result.outcome === "blocked_tier3_handoff") {
        setRecheckOutcomeBanner("blocked_tier3_handoff");
        toast.warning("A payroll loan recovery handoff is still pending — clearance is blocked until the payroll period is locked.");
      }
      invalidateExitAndClearance();
    },
    onError: (error: unknown) => {
      const parsed = peopleHubExitService.parseRecheckErrorResponse((error as {response?:unknown})?.response);
      if (parsed?.outcome === "asset_check_unavailable") {
        setRecheckOutcomeBanner("asset_check_unavailable");
      } else {
        setRecheckOutcomeBanner("recheck_failed");
      }
      invalidateExitAndClearance();
    },
  });

  const exitQuery = useQuery({
    queryKey: ["people-hub", "exits", exitId],
    queryFn: () => peopleHubExitService.getExit(exitId),
    retry: false,
  });

  const clearanceQuery = useQuery({
    queryKey: ["people-hub", "exits", exitId, "clearance"],
    queryFn: () => peopleHubExitService.getClearance(exitId),
    enabled: canViewClearance && exitQuery.isSuccess,
    retry: false,
  });

  const busy = signOffMutation.isPending || waiveMutation.isPending || recheckMutation.isPending;
  const exit = exitQuery.data;
  const progress = exit?.clearance_percentage;
  const assetClearance = clearanceQuery.data?.asset_clearance ?? {
    status: "unavailable" as const, outstanding_count: null, outstanding_assets: [],
  };
  return (
    <div className="min-w-0 space-y-4 py-2 font-sidebar [&_button:not([role=switch])]:rounded-none">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-brand-900">{exit?.employee?.name || "Exit case"}</h1>
          <p className="text-sm text-muted-foreground">{exit ? [exit.employee?.employee_code, exitLabel(exit.exit_type)].filter(Boolean).join(" · ") : "Employee separation details and clearance."}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" className={listingButton}><Link href="/people-hub/exits"><ArrowLeft className="size-3.5"/>Exit cases</Link></Button>
          <Button variant="outline" className={listingButton} disabled={exitQuery.isFetching || busy} onClick={()=>invalidateExitAndClearance()}><RefreshCw className="size-3.5"/>Refresh</Button>
        </div>
      </header>
      {exitQuery.isLoading ? <Section title="Exit details"><AppLoader label="Loading exit case…"/></Section> :
        exitQuery.isError || !exit ? <Section title="Exit details"><ApiFailure error={exitQuery.error}/><Button variant="outline" className={listingButton} onClick={()=>void exitQuery.refetch()}>Retry</Button></Section> :
      <>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Metric label="Status" value={exit.status_label || exitLabel(exit.status)}/>
        <Metric label="Last working date" value={formatDate(exit.last_working_date)}/>
        <Metric label="Clearance progress" value={typeof progress==="number"?progress+"%":"—"}/>
      </dl>
        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-none border-b border-border bg-background p-0">
            <TabsTrigger className={tabStyle} value="overview">Overview</TabsTrigger>
            {canViewClearance && <TabsTrigger value="clearance">Clearance</TabsTrigger>}
          </TabsList>

          <TabsContent value="overview">
            <Section title="Exit details">
              <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Exit type",exitLabel(exit.exit_type)],["Initiated by",exitLabel(exit.initiated_by)],
                  ["Initiation date",formatDate(exit.resignation_date)],["Notice period",exit.notice_period_days==null?"—":exit.notice_period_days+" days"],
                  ["Notice waived",exit.notice_period_waived?"Yes":"No"],["Primary reason",exitLabel(exit.exit_reason)],
                  ["Rehire eligible",exit.rehire_eligible==null?"—":exit.rehire_eligible?"Yes":"No"],
                  ["Blacklisted",exit.blacklisted==null?"—":exit.blacklisted?"Yes":"No"],
                ].map(([label,value])=><div key={label} className="min-w-0 border-b border-border pb-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}
              </dl>
              <div className="mt-4 space-y-3">
                {exit.exit_reason_detail&&<Note label="Reason details" value={exit.exit_reason_detail}/>}
                {exit.notice_waiver_reason&&<Note label="Notice waiver reason" value={exit.notice_waiver_reason}/>}
                {exit.blacklist_reason&&<Note label="Blacklist reason" value={exit.blacklist_reason}/>}
              </div>
              <div className="mt-4 border-t border-border pt-4"><p className="mb-2 text-xs text-muted-foreground">Clearance progress</p><Progress value={typeof progress==="number"?Math.max(0,Math.min(100,progress)):0} className="h-1.5 rounded-none"/></div>
            </Section>
          </TabsContent>
          <TabsContent value="history"><Section title="Decision evidence & activity history"><ExitEvidence record={exit}/></Section></TabsContent>

          {canViewClearance && (
            <TabsContent value="clearance" className="space-y-4">
              {clearanceQuery.isLoading && (
                <div className="flex justify-center p-8">
                  <AppLoader label="Loading clearance details…" />
                </div>
              )}

              {clearanceQuery.isError && (
                <section className="min-w-0 border border-border bg-background">
                  <div className="space-y-3 p-4">
                    Could not load clearance details.
                    <ApiFailure error={clearanceQuery.error}/><Button variant="outline" className={listingButton} onClick={()=>void clearanceQuery.refetch()}>Retry clearance</Button>
                  </div>
                </section>
              )}

              {clearanceQuery.data && (
                <>
                  <section className="min-w-0 border border-border bg-background">
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/25 px-4 py-3">
                      <div>
                        <h2 className="text-sm font-semibold text-primary">

                          Asset Clearance
                        </h2>
                        <p className="mt-1 text-xs text-muted-foreground">
                          What must this employee return before clearance can proceed?
                        </p>
                      </div>
                      <ClearanceStatusBadge result={assetClearance} />
                    </header>
                    <div className="p-4">
                      {(!["clear","blocked"].includes(assetClearance.status)) ? (
                        <p className="text-sm text-brand-700">
                          Asset status could not be retrieved from AMS. This is not a confirmation that nothing is
                          outstanding.
                        </p>
                      ) : assetClearance.status === "clear" && (assetClearance.outstanding_assets ?? []).length === 0 &&
                        (assetClearance.outstanding_software_seats ?? []).length === 0 ? (
                        <p className="text-sm text-brand-700">No outstanding assets.</p>
                      ) : (
                        <div className="space-y-2">
                          {!(assetClearance.outstanding_assets?.length || assetClearance.outstanding_software_seats?.length) && <p className="text-sm text-muted-foreground">Asset clearance remains blocked. No item details were returned.</p>}
                          {(assetClearance.outstanding_assets ?? []).map((asset) => (
                            <div
                              key={asset.assignment_uuid}
                              className="flex items-center justify-between rounded-none border border-border p-3"
                            >
                              <div>
                                <div className="font-semibold text-brand-900">{asset.asset_name ?? "Unnamed asset"}</div>
                                <div className="text-xs text-brand-700">{asset.asset_tag}</div>
                              </div>
                              <div className="text-xs text-brand-700">Assigned {formatDate(asset.assigned_date)}</div>
                            </div>
                          ))}
                          {(assetClearance.outstanding_software_seats ?? []).map((seat) => (
                            <div
                              key={seat.assignment_uuid}
                              className="flex items-center justify-between rounded-none border border-border p-3"
                            >
                              <div>
                                <div className="font-semibold text-brand-900">{seat.license_name ?? "Software license"}</div>
                                <div className="text-xs text-brand-700">
                                  Software seat — IT must revoke it in AMS, then recheck clearance
                                </div>
                              </div>
                              <div className="text-xs text-brand-700">Assigned {formatDate(seat.assigned_date)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="min-w-0 border border-border bg-background">
                    <header className="border-b border-border bg-muted/25 px-4 py-3">
                      <h2 className="text-sm font-semibold text-primary">

                        Clearance Checklist
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {clearanceQuery.data.clearance_percentage}% complete
                      </p>
                    </header>
                    <div className="space-y-3 p-4">
                      {clearanceQuery.data.items.length === 0 && (
                        <p className="text-sm text-brand-700">No checklist items are configured for this company.</p>
                      )}
                      {clearanceQuery.data.items.map((clearanceItem) => (
                        <div key={clearanceItem.id} className="rounded-none border border-border p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="font-semibold text-brand-900">{clearanceItem.item?.name}</div>
                              <div className="text-xs text-brand-700">
                                Responsible: {clearanceItem.item?.responsible_role?.replace("_", " ")}
                              </div>
                            </div>
                            <Badge
                              className={
                                clearanceItem.status === "pending"
                                  ? "bg-brand-500 text-white border-transparent"
                                  : clearanceItem.status === "cleared"
                                    ? "bg-brand-700 text-white border-transparent"
                                    : "bg-brand-300 text-brand-900 border-transparent"
                              }
                            >
                              {clearanceItem.status}
                            </Badge>
                          </div>
                          {clearanceItem.status === "cleared" && clearanceItem.cleared_by && (
                            <div className="mt-2 text-xs text-brand-700">
                              Cleared by {clearanceItem.cleared_by.name} on {formatDate(clearanceItem.cleared_at)}
                            </div>
                          )}
                          {clearanceItem.status === "waived" && clearanceItem.waived_by && (
                            <div className="mt-2 text-xs text-brand-700">
                              Waived by {clearanceItem.waived_by.name}: {clearanceItem.waive_reason}
                            </div>
                          )}
                          {clearanceItem.status === "pending" && canManageClearance && (
                            <div className="mt-3 flex gap-2">
                              <Button
                                size="sm"
                                className="bg-brand-800 text-white hover:bg-brand-900"
                                disabled={busy} onClick={() => {signOffMutation.reset();setSignOffRemarks("");setSignOffTarget(clearanceItem.id);}}
                              >
                                Sign Off
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-brand-500 text-brand-600"
                                disabled={busy} onClick={() => {waiveMutation.reset();setWaiveReason("");setWaiveTarget(clearanceItem.id);}}
                              >
                                Waive
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                  {canManageClearance && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border bg-muted/20 p-4">
                      <div>
                        <p className="text-sm font-semibold text-brand-900">Recheck Clearance</p>
                        <p className="text-xs text-brand-700">Re-evaluate the checklist and AMS asset status now.</p>
                        {recheckOutcomeBanner === "asset_check_unavailable" && (
                          <p className="mt-2 text-xs font-semibold text-brand-800">
                            Could not verify asset-return status. Please try again shortly.
                          </p>
                        )}
                        {recheckOutcomeBanner === "blocked_tier3_handoff" && (
                          <p className="mt-2 text-xs font-semibold text-brand-800">
                            A payroll loan recovery handoff is still pending — clearance is blocked until the payroll period is locked.
                          </p>
                        )}
                      </div>
                      {recheckOutcomeBanner==="recheck_failed"&&<ApiFailure error={recheckMutation.error}/>}
                      <Button
                        className="bg-brand-800 text-white hover:bg-brand-900"
                        disabled={busy}
                        onClick={() => recheckMutation.mutate()}
                      >
                        Recheck
                      </Button>
                    </div>
                  )}
                </>
              )}
            </TabsContent>
          )}
        </Tabs>
      </>}

      <Dialog open={!!signOffTarget} onOpenChange={(open) => { if (!open && !signOffMutation.isPending) setSignOffTarget(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none border border-border bg-background font-sidebar [&_button]:rounded-none">
          <DialogHeader>
            <DialogTitle className="text-brand-900">Sign off this clearance item?</DialogTitle>
            <DialogDescription className="text-brand-700">
              This may immediately clear the exit and create a Final Settlement if it&apos;s the last outstanding item
              and AMS reports no outstanding assets.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="clearance-signoff-remarks">Remarks (optional)</Label>
          <Textarea id="clearance-signoff-remarks" maxLength={1000} disabled={signOffMutation.isPending}
            value={signOffRemarks}
            onChange={(e) => setSignOffRemarks(e.target.value)}
            placeholder="Remarks (optional)"
            className="border-border"
          />
          {signOffMutation.error&&<ApiFailure error={signOffMutation.error}/>}
          <DialogFooter>
            <Button variant="outline" disabled={signOffMutation.isPending} onClick={() => setSignOffTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-brand-800 text-white hover:bg-brand-900"
              disabled={signOffMutation.isPending}
              onClick={() => signOffTarget && signOffMutation.mutate(signOffTarget)}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!waiveTarget} onOpenChange={(open) => { if (!open && !waiveMutation.isPending) setWaiveTarget(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-none border border-border bg-background font-sidebar [&_button]:rounded-none">
          <DialogHeader>
            <DialogTitle className="text-brand-900">Waive this clearance item?</DialogTitle>
            <DialogDescription className="text-brand-700">
              A reason is required and will be recorded against this item.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="clearance-waiver-reason">Waiver reason</Label>
          <Textarea id="clearance-waiver-reason" maxLength={500} disabled={waiveMutation.isPending}
            value={waiveReason}
            onChange={(e) => setWaiveReason(e.target.value)}
            placeholder="Reason for waiving (required, at least 5 characters)"
            className="border-border"
          />
          {waiveMutation.error&&<ApiFailure error={waiveMutation.error}/>}
          <DialogFooter>
            <Button variant="outline" disabled={waiveMutation.isPending} onClick={() => setWaiveTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-brand-600 text-white hover:bg-brand-700"
              disabled={waiveMutation.isPending || waiveReason.trim().length < 5 || waiveReason.length > 500}
              onClick={() => waiveTarget && waiveMutation.mutate(waiveTarget)}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const tabStyle="h-10 shrink-0 rounded-none border-b-2 border-transparent px-4 text-[length:var(--ui-control-size)] text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:text-primary data-[state=active]:shadow-none";
function Section({title,children}:{title:string;children:ReactNode}) {
 return <section className="min-w-0 border border-border bg-background"><h2 className="border-b border-border bg-muted/25 px-4 py-3 text-sm font-semibold text-primary">{title}</h2><div className="p-4">{children}</div></section>;
}
function Metric({label,value}:{label:string;value:string}) {
 return <div className="min-w-0 border border-border border-t-2 border-t-brand-500 bg-background p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-2 break-words text-xl font-semibold text-primary">{value}</dd></div>;
}
function Note({label,value}:{label:string;value:string}) {
 return <div><h3 className="text-xs text-muted-foreground">{label}</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm">{value}</p></div>;
}
function ApiFailure({error}:{error:unknown}) {
 const issue=parseApiError(error);
 return <div role="alert" className="space-y-1 whitespace-pre-line text-sm text-destructive"><p>{issue.message}</p>{Object.entries(issue.fieldErrors).map(([key,messages])=><p key={key}>{messages.join(" ")}</p>)}{issue.requestId&&<p className="text-xs">Request reference {issue.requestId}</p>}</div>;
}
