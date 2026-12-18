"use client";

/**
 * FlexiDesk (system shell) — grievance committees (flexidesk.committee.manage).
 *
 * Committees are tenant data, not roles. A committee needs at least three non-observer members before it can be
 * assigned to a case; the chairperson is always a member. A committee that has been used for a case cannot lose members:
 * dissolve it and form a new one, so the record of who sat stays intact.
 */

import React from "react";
import Link from "next/link";
import { AppLoader } from "@/components/ui/app-loader";
import { Button } from "@/components/ui/button";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "../../../connect-central/access/permissions/permission-dialog";
import { listingButton } from "@/components/shared/listing-ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flexiDeskKeys, flexiDeskService } from "@/services/flexi-desk.service";
import { formatTicketDate, parseApiError } from "@/lib/flexi-desk";
import type { GrievanceCommittee, PersonOption } from "@/types/flexi-desk.types";

const input = "w-full rounded-none border border-border bg-background px-3 py-2 text-[13px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const secondary = "inline-flex min-h-9 items-center justify-center rounded-none border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50";

/** Name search over active people in this company. Names and ids only. */
function PersonPicker({ label, onPick }: { label: string; onPick: (p: PersonOption) => void }) {
  const [term, setTerm] = React.useState("");
  const results = useQuery({
    queryKey: flexiDeskKeys.committeePeople(term),
    queryFn: () => flexiDeskService.searchCommitteePeople(term),
    enabled: term.trim().length >= 2,
    staleTime: 30_000,
  });

  return (
    <div className="space-y-1">
      <label className="block text-xs text-muted-foreground">
        {label}
        <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Type a name…" className={`${input} mt-1`} />
      </label>
      {term.trim().length >= 2 && (
        <ul className="max-h-40 overflow-auto rounded-lg border border-border bg-background text-sm">
          {results.isPending ? <li className="px-3 py-2"><AppLoader variant="inline" label="Searching…"/></li> : results.isError ? <li role="alert" className="px-3 py-2 text-xs text-destructive">{parseApiError(results.error)?.message??'Could not search people.'}</li> : (results.data ?? []).length === 0 ? <li className="px-3 py-2 text-muted-foreground">No matches.</li> : (
            (results.data ?? []).map((p) => (
              <li key={p.uuid}>
                <button type="button" onClick={() => { onPick(p); setTerm(""); }} className="block w-full px-3 py-2 text-left hover:bg-muted/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30">{p.name}</button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function CreateCommittee({ onCreated, onClose }: { onCreated: () => void; onClose: () => void }) {
  const [name, setName] = React.useState("");
  const [chair, setChair] = React.useState<PersonOption | null>(null);
  const [members, setMembers] = React.useState<PersonOption[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => flexiDeskService.createCommittee({ name: name.trim(), chairperson_uuid: chair!.uuid, members: members.map((m) => ({ user_uuid: m.uuid })) }),
    onSuccess: () => {
      setName("");
      setChair(null);
      setMembers([]);
      setError(null);
      onCreated();
    },
    onError: (err) => setError(parseApiError(err)?.message ?? "Could not create the committee."),
  });

  const total = members.filter((m) => m.uuid !== chair?.uuid).length + (chair ? 1 : 0);

  return (
    <Modal title="Form a committee" description="Select a chairperson and members for formal grievance cases." busy={create.isPending} onClose={onClose} footer={<><Button variant="outline" disabled={create.isPending} onClick={onClose}>Cancel</Button><Button disabled={create.isPending || name.trim().length < 3 || !chair} onClick={()=>create.mutate()}>{create.isPending?"Creating…":"Create committee"}</Button></>}>
      <fieldset disabled={create.isPending} className="space-y-4 border-0 p-0">
      <div>
        <label htmlFor="committee-name" className="mb-1 block text-xs text-muted-foreground">Name</label>
        <input id="committee-name" value={name} onChange={(e) => setName(e.target.value)} className={input} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <PersonPicker label="Chairperson" onPick={setChair} />
          <p className="mt-1 text-sm text-foreground">{chair ? <>Chair: <strong>{chair.name}</strong></> : <span className="text-muted-foreground">No chairperson chosen.</span>}</p>
        </div>
        <div>
          <PersonPicker label="Add a member" onPick={(p) => setMembers((cur) => (cur.some((m) => m.uuid === p.uuid) || p.uuid === chair?.uuid ? cur : [...cur, p]))} />
          <ul className="mt-1 flex flex-wrap gap-2 text-xs">
            {members.map((m) => (
              <li key={m.uuid} className="flex items-center gap-1 rounded-full bg-primary/5 px-2 py-0.5">
                {m.name}
                <button type="button" aria-label={`Remove ${m.name}`} onClick={() => setMembers((cur) => cur.filter((x) => x.uuid !== m.uuid))} className="text-muted-foreground hover:text-primary">×</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{total} member{total === 1 ? "" : "s"} so far. At least 3 are needed before it can be assigned to a case; 3 to 5 is recommended.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </fieldset>
    </Modal>
  );
}

function CommitteeCard({ committee, onChanged }: { committee: GrievanceCommittee; onChanged: () => void }) {
  const [confirmDissolve, setConfirmDissolve] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fail = (err: unknown) => setError(parseApiError(err)?.message ?? "That did not work.");
  const ok = () => {
    setError(null);
    onChanged();
  };
  const add = useMutation({ mutationFn: (p: PersonOption) => flexiDeskService.addCommitteeMember(committee.uuid, p.uuid), onSuccess: ok, onError: fail });
  const remove = useMutation({ mutationFn: (userUuid: string) => flexiDeskService.removeCommitteeMember(committee.uuid, userUuid), onSuccess: ok, onError: fail });
  const dissolve = useMutation({ mutationFn: () => flexiDeskService.dissolveCommittee(committee.uuid), onSuccess: () => {setConfirmDissolve(false);ok();}, onError: fail });
  const enough = committee.eligible_member_count >= committee.minimum_members;

  return (
    <article className={`space-y-4 rounded-lg border p-5 ${committee.is_active ? "border-border bg-background" : "border-dashed border-border bg-muted/20"}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-primary">{committee.name}</h3>
          <p className="text-xs text-muted-foreground">
            {committee.is_active ? `Formed ${formatTicketDate(committee.formed_at)}` : `Dissolved ${formatTicketDate(committee.dissolved_at)}`}
            {committee.is_active && !enough ? ` · needs ${committee.minimum_members - committee.eligible_member_count} more to be assignable` : ""}
          </p>
        </div>
        {committee.is_active && <button type="button" disabled={dissolve.isPending} onClick={() => {setError(null);setConfirmDissolve(true);}} className={secondary}>Dissolve</button>}
      </header>

      <ul className="divide-y divide-border text-sm">
        {committee.members.map((m) => (
          <li key={m.user_uuid ?? m.name} className="flex items-center justify-between py-1.5">
            <span>{m.name} <span className="text-xs capitalize text-muted-foreground">· {m.role}</span></span>
            {committee.is_active && m.role !== "chairperson" && m.user_uuid && (
              <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(m.user_uuid!)} className="text-xs text-muted-foreground underline hover:no-underline">Remove</button>
            )}
          </li>
        ))}
      </ul>

      {committee.is_active && <PersonPicker label="Add a member" onPick={(p) => add.mutate(p)} />}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {confirmDissolve&&<Modal title="Dissolve committee" description={committee.name} busy={dissolve.isPending} onClose={()=>setConfirmDissolve(false)} footer={<><Button variant="outline" disabled={dissolve.isPending} onClick={()=>setConfirmDissolve(false)}>Cancel</Button><Button variant="destructive" disabled={dissolve.isPending} onClick={()=>dissolve.mutate()}>{dissolve.isPending?'Dissolving…':'Dissolve committee'}</Button></>}><p className="text-sm leading-6 text-muted-foreground">This committee will become inactive. Its membership history stays available for the cases it handled.</p>{error&&<p role="alert" className="text-xs text-destructive">{error}</p>}</Modal>}
    </article>
  );
}

export default function CommitteesPage() {
  const [creating,setCreating] = React.useState(false);
  const [search,setSearch] = React.useState("");
  const queryClient = useQueryClient();
  const [showDissolved, setShowDissolved] = React.useState(false);
  const committees = useQuery({ queryKey: flexiDeskKeys.committees(showDissolved), queryFn: () => flexiDeskService.getCommittees(showDissolved), retry: false });
  const forbidden = (committees.error as { response?: { status?: number } } | null)?.response?.status === 403;
  const refresh = () => queryClient.invalidateQueries({ queryKey: [...flexiDeskKeys.all, "committees"] });

  return (
    <div className="space-y-5 py-2 font-sidebar">
      <Link href="/flexi-desk/grievances" className="inline-flex items-center gap-2 text-xs font-medium text-primary hover:underline"><ArrowLeft className="size-3.5"/>Grievances</Link>
      <div className="flex flex-wrap items-start justify-between gap-4"><div>
        <h1 className="text-2xl font-semibold tracking-tight text-primary">Grievance committees</h1>
        <p className="mt-1 text-sm text-muted-foreground">Panels that investigate formal grievances. Members can read the case they are assigned to; investigation notes are limited to the chairperson and investigator.</p>
      </div><div className="flex gap-2"><Button variant="outline" className={listingButton} disabled={committees.isFetching} onClick={()=>void committees.refetch()}><RefreshCw className="size-3.5"/>Refresh</Button><Button className={listingButton} onClick={()=>setCreating(true)} disabled={forbidden}><Plus className="size-3.5"/>Form committee</Button></div></div>
      {forbidden ? (
        <div role="alert" className="rounded-lg border border-border bg-background p-6 text-sm text-muted-foreground">You do not have permission to manage committees.</div>
      ) : (
        <>
          {creating&&<CreateCommittee onClose={()=>setCreating(false)} onCreated={()=>{setCreating(false);void refresh();}}/>}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-background p-3"><label className="flex items-center gap-2 text-xs text-foreground/80"><Checkbox checked={showDissolved} onCheckedChange={value=>setShowDissolved(value===true)}/>Include dissolved committees</label><div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2 size-3.5 text-muted-foreground"/><Input aria-label="Search committees" placeholder="Search committees…" className="h-8 rounded-none pl-8 text-xs" value={search} onChange={event=>setSearch(event.target.value)}/></div></div>
          {committees.isPending ? (
            <AppLoader label="Loading committees…"/>
          ) : committees.isError ? (
            <div role="alert" className="space-y-3 border border-destructive/20 bg-destructive/5 p-4"><p className="text-sm text-destructive">{parseApiError(committees.error)?.message ?? "Could not load committees."}</p><Button variant="outline" className={listingButton} onClick={()=>void committees.refetch()}>Retry</Button></div>
          ) : (committees.data ?? []).filter(item=>item.name.toLowerCase().includes(search.toLowerCase())).length === 0 ? (
            <p className="rounded-lg border border-dashed border-border bg-background p-10 text-center text-sm text-muted-foreground">{search?"No committees match your search.":"No committees yet."}</p>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2">{(committees.data ?? []).filter(item=>item.name.toLowerCase().includes(search.toLowerCase())).map((c) => <CommitteeCard key={c.uuid} committee={c} onChanged={refresh} />)}</div>
          )}
        </>
      )}
    </div>
  );
}
