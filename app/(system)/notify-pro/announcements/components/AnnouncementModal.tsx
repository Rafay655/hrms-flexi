// components/announcements/AnnouncementModal.tsx
import React, { useEffect, useRef, useState } from "react";
import {AnnouncementContent} from "@/components/announcement-content";
import {AppLoader} from "@/components/ui/app-loader";
import {parseApiError} from "@/lib/api-error";
import Image from "next/image";
import {
  AlertCircle,
  X,
  Bell,
  Smartphone,
  Mail,
  MessageSquare,
  Bold,
  Italic,
  Link2,
  Strikethrough, List, ListOrdered, Heading2, Quote, Code2, Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { Announcement, AnnouncementFormState, ImportanceLevel } from "@/types/announcements";
import {
  ALL_ROLES,
  IMPORTANCE_CONFIG,
  EMPTY_FORM,
} from "@/constants/announcements";
import { toDatetimeLocal, validateForm } from "@/lib/announcement-utils";
import { useCreateAnnouncement, useUpdateAnnouncement } from "@/hooks/useAnnouncements";

interface AnnouncementModalProps {
  open: boolean;
  editTarget: Announcement | null;
  onClose: () => void;
  onSaved: () => void;
}

export const AnnouncementModal: React.FC<AnnouncementModalProps> = ({
  open,
  editTarget,
  onClose,
  onSaved,
}) => {
  const isEdit = editTarget !== null;
  const [form, setForm] = useState<AnnouncementFormState>(EMPTY_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showPreview,setShowPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { mutate: createMutate, isPending: isCreating } = useCreateAnnouncement();
  const { mutate: updateMutate, isPending: isUpdating } = useUpdateAnnouncement();
  const isSaving = isCreating || isUpdating;

  useEffect(() => {
    if (!open) return;
    if (editTarget) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Initialize the draft from the selected server record.
      setForm({
        title: editTarget.title,
        body: editTarget.body,
        importance: editTarget.importance,
        target_all: editTarget.target_roles === null || editTarget.target_roles.length === 0,
        target_roles: editTarget.target_roles ?? [],
        in_app_enabled: editTarget.channels.includes("in_app"),
        email_enabled: editTarget.channels.includes("email"),
        whatsapp_enabled: editTarget.channels.includes("whatsapp"),
        push_enabled: editTarget.channels.includes("push"),
        is_draft: editTarget.is_draft,
        publish_mode: editTarget.publish_at ? "schedule" : "now",
        publish_at: toDatetimeLocal(editTarget.publish_at),
        expires_at: toDatetimeLocal(editTarget.expires_at),
      });
      setImagePreview(editTarget.image_url ?? null);
      setImageFile(null);
    } else {
      setForm(EMPTY_FORM);
      setImagePreview(null);
      setImageFile(null);
    }
    setValidationError(null);

  }, [open, editTarget]);

  useEffect(() => () => {
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const wrapSelection = (prefix: string, suffix: string = prefix) => {
    const el = textareaRef.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end, value } = el;
    const selected = value.slice(start, end) || "text";
    const next = value.slice(0, start) + prefix + selected + suffix + value.slice(end);
    setForm((f) => ({ ...f, body: next }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  };

  const prefixLines = (prefix:string) => {
    const el=textareaRef.current;if(!el)return;
    const start=el.value.lastIndexOf('\n',el.selectionStart-1)+1;const end=el.value.indexOf('\n',el.selectionEnd);const stop=end<0?el.value.length:end;
    const selected=el.value.slice(start,stop)||'Text';const replacement=selected.split('\n').map((line,index)=>`${prefix==='1. '?`${index+1}. `:prefix}${line}`).join('\n');
    setForm(f=>({...f,body:el.value.slice(0,start)+replacement+el.value.slice(stop)}));
    requestAnimationFrame(()=>{el.focus();el.setSelectionRange(start,start+replacement.length);});
  };

  const set = <K extends keyof AnnouncementFormState>(key: K, value: AnnouncementFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleRole = (role: string) =>
    setForm((f) => ({
      ...f,
      target_roles: f.target_roles.includes(role)
        ? f.target_roles.filter((r) => r !== role)
        : [...f.target_roles, role],
    }));

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file) {
      setImageFile(file);
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
      setImagePreview(URL.createObjectURL(file));
    } else {
      setImageFile(null);
      setImagePreview(null);
    }
  };

  const handleSave = () => {
    const err = validateForm(form);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);

    const formData = new FormData();
    formData.append("title", form.title.trim());
    formData.append("body", form.body.trim());
    formData.append("importance", form.importance);

    if (form.target_all) {
      formData.append("target_all", "1");
      formData.append("target_roles", "");
    } else {
      formData.append("target_all", "0");
      formData.append("target_roles", JSON.stringify(form.target_roles));
    }

    const channels: string[] = [];
    if (form.in_app_enabled) channels.push("in_app");
    if (form.push_enabled) channels.push("push");
    if (form.email_enabled) channels.push("email");
    if (form.whatsapp_enabled) channels.push("whatsapp");
    formData.append("channels", JSON.stringify(channels));
    formData.append("email_enabled", form.email_enabled ? "1" : "0");
    formData.append("whatsapp_enabled", form.whatsapp_enabled ? "1" : "0");
    formData.append("push_enabled", form.push_enabled ? "1" : "0");

    formData.append("is_draft", form.is_draft ? "1" : "0");
    if (!form.is_draft) {
      if (form.publish_mode === "schedule" && form.publish_at) {
        formData.append("publish_at", form.publish_at);
      } else {
        formData.append("publish_at", "");
      }
    }
    if (form.expires_at) {
      formData.append("expires_at", form.expires_at);
    }
    if (imageFile) {
      formData.append("image", imageFile);
    }

    if (isEdit) {
      updateMutate({ uuid: editTarget!.uuid, formData }, { onSuccess: onSaved, onError:error=>setValidationError(parseApiError(error).message) });
    } else {
      createMutate(formData, { onSuccess: onSaved, onError:error=>setValidationError(parseApiError(error).message) });
    }
  };

  const [nowDatetimeLocal] = useState(()=>new Date(Date.now() + 60_000).toISOString().slice(0, 16));

  return (
    <Dialog open={open} onOpenChange={(o) => {if(!o&&!isSaving)onClose();}}>
      <DialogContent onEscapeKeyDown={event=>{if(isSaving)event.preventDefault();}} onInteractOutside={event=>{if(isSaving)event.preventDefault();}} className="flex max-h-[90dvh] w-full flex-col gap-0 overflow-hidden rounded-sm border-border bg-background p-0 font-sidebar sm:max-w-3xl data-[state=open]:animate-none data-[state=closed]:animate-none [&_input]:rounded-none [&_textarea]:rounded-none [&_button:not([role=switch])]:rounded-none" showCloseButton={false}>
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base font-semibold text-primary">
            {isEdit ? "Edit Announcement" : "New Announcement"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {validationError && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {validationError}
            </div>
          )}

          {/* Mode: Draft vs Publish */}
          <div className="space-y-2">
            <Label>Mode</Label>
            <div className="flex gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="is_draft"
                  checked={form.is_draft}
                  onChange={() => set("is_draft", true)}
                  className="accent-[#1E1B4B]"
                />
                Save as Draft
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="is_draft"
                  checked={!form.is_draft}
                  onChange={() => set("is_draft", false)}
                  className="accent-[#1E1B4B]"
                />
                Publish / Schedule
              </label>
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="ann-title">Title</Label>
            <Input
              id="ann-title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Office closed on public holiday"
              maxLength={255}
            />
            <p className="text-right text-[10px] text-muted-foreground">{form.title.length} / 255</p>
          </div>

          {/* Body */}
          <div className="space-y-1.5">
            <Label htmlFor="ann-body">Body</Label>
            <div className="flex flex-wrap items-center gap-1 rounded-t-md border border-b-0 border-input bg-muted px-2 py-1.5">
              {[
                { Icon: Bold, title: "Bold", prefix:"**",suffix:"**" },
                { Icon: Italic, title: "Italic", prefix:"_",suffix:"_" },
                { Icon: Link2, title: "Link", prefix:"[",suffix:"](https://example.com)" },
                { Icon: Strikethrough, title: "Strikethrough", prefix:"~~",suffix:"~~" },
                { Icon: Code2, title: "Inline code", prefix:"`",suffix:"`" },
              ].map(({ Icon, title, prefix, suffix }) => (
                <button
                  key={title}
                  type="button"
                  onClick={()=>wrapSelection(prefix,suffix)}
                  title={title}
                  aria-label={title}
                  className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ))}
              {[{Icon:Heading2,title:'Heading',prefix:'## '},{Icon:List,title:'Bullet list',prefix:'- '},{Icon:ListOrdered,title:'Numbered list',prefix:'1. '},{Icon:Quote,title:'Quote',prefix:'> '}].map(({Icon,title,prefix})=><button key={title} type="button" title={title} aria-label={title} onClick={()=>prefixLines(prefix)} className="flex size-7 items-center justify-center text-muted-foreground hover:bg-background hover:text-primary"><Icon className="size-3.5"/></button>)}
              <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 gap-1 px-2 text-xs" aria-pressed={showPreview} onClick={()=>setShowPreview(value=>!value)}><Eye className="size-3.5"/>{showPreview?'Hide preview':'Preview'}</Button>
            </div>
            <Textarea
              id="ann-body"
              ref={textareaRef}
              value={form.body}
              onChange={(e) => set("body", e.target.value)}
              placeholder="Write your announcement. Select text to format it, then use Preview to check the result."
              className="min-h-[140px] rounded-t-none"
            />
          </div>

          {showPreview&&<section aria-label="Announcement body preview" className="rounded-lg border border-border bg-muted/10 p-4"><h3 className="mb-4 text-xs font-semibold text-muted-foreground">Announcement preview</h3><AnnouncementContent body={form.body||'Your announcement will appear here.'}/></section>}
          {/* Image Upload */}
          <div className="space-y-2">
            <Label htmlFor="ann-image">Image (optional)</Label>
            <Input id="ann-image" type="file" accept="image/*" onChange={handleImageChange} className="max-w-sm" />
            {imagePreview && (
              <div className="relative mt-2 inline-block">
                <Image unoptimized width={320} height={160} src={imagePreview} alt="Preview" className="h-24 w-auto rounded-md border border-border object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
                    setImageFile(null);
                    setImagePreview(null);
                  }}
                  className="absolute -right-2 -top-2 rounded-full bg-destructive/5 p-1 text-primary-foreground hover:bg-destructive/5"
                  aria-label="Remove image"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {/* Importance */}
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-foreground">Importance</legend>
            <div className="grid grid-cols-3 gap-3">
              {(["normal", "important", "urgent"] as ImportanceLevel[]).map((imp) => {
                const cfg = IMPORTANCE_CONFIG[imp];
                const selected = form.importance === imp;
                return (
                  <button
                    key={imp}
                    type="button"
                    onClick={() => set("importance", imp)}
                    aria-pressed={selected}
                    className={cn(
                      "rounded-lg border px-3 py-2.5 text-xs font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected ? cn(cfg.className, cfg.selectedRing) : "border-border bg-background text-foreground hover:border-border hover:bg-muted"
                    )}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Target Audience */}
          <div className="space-y-3">
            <span className="text-sm font-medium text-foreground">Target Audience</span>
            <div className="flex items-center gap-2">
              <Checkbox id="target-all" checked={form.target_all} onCheckedChange={(checked) => set("target_all", !!checked)} />
              <label htmlFor="target-all" className="cursor-pointer text-sm text-foreground">All users</label>
            </div>
            {!form.target_all && (
              <div className="ml-1 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
                {ALL_ROLES.map((role) => (
                  <div key={role.value} className="flex items-center gap-2">
                    <Checkbox
                      id={`role-${role.value}`}
                      checked={form.target_roles.includes(role.value)}
                      onCheckedChange={() => toggleRole(role.value)}
                    />
                    <label htmlFor={`role-${role.value}`} className="cursor-pointer text-sm text-foreground">
                      {role.label}
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Delivery Channels */}
          <div className="space-y-3">
            <span className="text-sm font-medium text-foreground">Delivery Channels</span>
            <div className="space-y-2">
              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted px-3 py-2.5">
                <Checkbox
                  id="ch-in-app"
                  checked={form.in_app_enabled}
                  onCheckedChange={(checked) => set("in_app_enabled", checked === true)}
                />
                <label htmlFor="ch-in-app" className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-foreground">
                  <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                  In-App Notification
                </label>
              </div>

              <div className={cn(
                "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                form.push_enabled ? "border-border bg-background" : "border-border bg-muted"
              )}>
                <Checkbox
                  id="ch-push"
                  checked={form.push_enabled}
                  onCheckedChange={(checked) => set("push_enabled", !!checked)}
                />
                <label htmlFor="ch-push" className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-foreground">
                  <Smartphone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  Push Notification
                </label>
              </div>

              <div className={cn(
                "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                form.email_enabled ? "border-indigo-300 bg-indigo-50" : "border-border bg-background"
              )}>
                <Checkbox
                  id="ch-email"
                  checked={form.email_enabled}
                  onCheckedChange={(checked) => set("email_enabled", !!checked)}
                />
                <label htmlFor="ch-email" className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-foreground">
                  <Mail className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  Email
                </label>
              </div>

              <div className={cn(
                "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                form.whatsapp_enabled ? "border-emerald-300 bg-emerald-50" : "border-border bg-background"
              )}>
                <Checkbox
                  id="ch-whatsapp"
                  checked={form.whatsapp_enabled}
                  onCheckedChange={(checked) => set("whatsapp_enabled", !!checked)}
                />
                <label htmlFor="ch-whatsapp" className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-foreground">
                  <MessageSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  WhatsApp
                </label>
              </div>
            </div>
          </div>

          {/* Publish Timing (only if not draft) */}
          {!form.is_draft && (
            <div className="space-y-3">
              <span className="text-sm font-medium text-foreground">Publish Timing</span>
              <div className="flex gap-5">
                {(["now", "schedule"] as const).map((mode) => (
                  <label key={mode} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                    <input
                      type="radio"
                      name="publish-mode"
                      value={mode}
                      checked={form.publish_mode === mode}
                      onChange={() => set("publish_mode", mode)}
                      className="accent-[#1E1B4B]"
                    />
                    {mode === "now" ? "Publish now" : "Schedule"}
                  </label>
                ))}
              </div>
              {form.publish_mode === "schedule" && (
                <div className="space-y-1">
                  <Label htmlFor="publish-at" className="text-xs text-muted-foreground">Schedule date &amp; time</Label>
                  <Input
                    id="publish-at"
                    type="datetime-local"
                    value={form.publish_at}
                    onChange={(e) => set("publish_at", e.target.value)}
                    min={nowDatetimeLocal}
                    className="max-w-xs"
                  />
                </div>
              )}
            </div>
          )}

          {/* Expires At */}
          <div className="space-y-1.5 pb-2">
            <Label htmlFor="expires-at" className="text-sm font-medium text-foreground">
              Expires At <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="expires-at"
              type="datetime-local"
              value={form.expires_at}
              onChange={(e) => set("expires_at", e.target.value)}
              min={form.publish_at || nowDatetimeLocal}
              className="max-w-xs"
            />
            <p className="text-xs text-muted-foreground">After this time the announcement will be marked as expired.</p>
          </div>
        </div>

        <DialogFooter className="gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving} className="bg-primary text-primary-foreground hover:bg-[#2d2a6e]">
            {isSaving ? (
              <>
                <AppLoader variant="inline" label="" className="text-inherit"/>
                Saving…
              </>
            ) : form.is_draft ? (
              "Save as Draft"
            ) : form.publish_mode === "now" ? (
              "Publish Now"
            ) : (
              "Schedule"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
