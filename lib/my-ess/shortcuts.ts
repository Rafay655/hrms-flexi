export type PersonalShortcut={id:string;label:string;href:string;icon:string};
export function shortcutHref(value:string):string|null{
 const href=value.trim();
 if(!href||href.length>2048||/[\u0000-\u0020\u007f\\]/.test(href))return null;
 if(href.startsWith('/')&&!href.startsWith('//'))return href;
 try{const url=new URL(href);return (url.protocol==='https:'||url.protocol==='http:')&&!!url.hostname&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
