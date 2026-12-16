export function formatDeskTime(value:string|null|undefined,timeZone:string){
 if(!value)return '—';
 const date=new Date(value);if(Number.isNaN(date.getTime()))return '—';
 try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone}).format(date);}catch{return '—';}
}
