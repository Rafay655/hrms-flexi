"use client";
import {useRef,useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import type {EssAssignedAsset} from '@/types/ess-profile';
import {essProfileService} from '@/services/ess-profile.service';
import {ListingTable} from '@/components/shared/listing-ui';
import {Modal} from '@/components/shared/directory-ui';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {ApiErrorState} from '@/components/ui/api-error-state';
export function ProfileAssignedAssets({assets}:{assets?:EssAssignedAsset[]}){
 const [selected,setSelected]=useState<EssAssignedAsset|null>(null),[description,setDescription]=useState(''),[sent,setSent]=useState(false);
 const lock=useRef(false);
 const issue=useMutation({mutationFn:()=>essProfileService.reportAssetIssue(selected!.uuid,description.trim()),retry:false,onSuccess:()=>{setSelected(null);setSent(true);},onSettled:()=>{lock.current=false;}});
 return <section className="space-y-4 font-sidebar"><div><h2 className="text-base font-semibold text-primary">Assigned assets</h2><p className="mt-1 text-sm text-muted-foreground">Equipment currently assigned to you.</p></div>{assets===undefined?<p className="border border-border p-5 text-sm text-muted-foreground">Assigned assets are unavailable in this profile response.</p>:<div className="border border-border"><ListingTable rows={assets} rowKey={row=>row.uuid} empty="No assets are currently assigned to you." columns={[
 {key:'asset',label:'Asset',render:row=><div><p className="font-medium">{row.asset.name??'Unnamed asset'}</p><p className="text-xs text-muted-foreground">{row.asset.asset_tag??'—'}</p></div>},
 {key:'details',label:'Equipment details',render:row=><div><p>{[row.asset.category??row.asset.asset_type,row.asset.make,row.asset.model].filter(Boolean).join(' · ')||'—'}</p><p className="text-xs text-muted-foreground">Serial: {row.asset.serial_number??'—'}</p></div>},
 {key:'condition',label:'Condition / type',render:row=><div><p className="capitalize">{(row.asset.condition??row.condition_at_issue??'—').replaceAll('_',' ')}</p><p className="text-xs capitalize text-muted-foreground">{row.assignment_type?.replaceAll('_',' ')??'—'}</p></div>},
 {key:'date',label:'Assigned',render:row=>row.assigned_date??'—'},
 {key:'return',label:'Expected return',render:row=><div><p>{row.expected_return_date??'Not scheduled'}</p>{row.is_overdue&&<p className="text-xs text-destructive">Overdue</p>}</div>},
 {key:'actions',label:'Actions',render:row=><Button variant="outline" size="sm" className="rounded-none" onClick={()=>{issue.reset();setDescription('');setSelected(row);}}>Report issue</Button>}
 ]}/></div>}
 {selected&&<Modal title="Report an asset issue" description={selected.asset.name??selected.asset.asset_tag??'Assigned equipment'} onClose={()=>{if(!issue.isPending)setSelected(null);}} footer={<><Button variant="outline" disabled={issue.isPending} onClick={()=>setSelected(null)}>Cancel</Button><Button disabled={issue.isPending||description.trim().length<5||description.trim().length>1000} onClick={()=>{if(lock.current)return;lock.current=true;issue.mutate();}}>{issue.isPending?'Submitting…':'Submit issue'}</Button></>}><div className="space-y-2"><Label htmlFor="asset-issue-description">Describe the issue</Label><Textarea id="asset-issue-description" value={description} maxLength={1000} onChange={event=>setDescription(event.target.value)} disabled={issue.isPending}/><p className="text-xs text-muted-foreground">Enter 5–1,000 characters.</p>{issue.error&&<ApiErrorState error={issue.error}/>}</div></Modal>}
 {sent&&<Modal title="Issue reported" description="Your asset issue was submitted for review." onClose={()=>setSent(false)} footer={<Button onClick={()=>setSent(false)}>Done</Button>}><p className="text-sm">Your equipment assignment remains unchanged.</p></Modal>}
 </section>;
}
