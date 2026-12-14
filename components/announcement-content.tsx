import {Fragment,type ReactNode} from 'react';

/** Render the announcement editor's Markdown subset as React nodes; raw HTML is never executed. */
function inline(text:string,depth=0):ReactNode {
 if(depth>5)return text;
 const expression=/(\*\*([^\n]+?)\*\*|__([^\n]+?)__|~~([^\n]+?)~~|`([^`\n]+)`|\[([^\]\n]+)\]\(([^\s)]+)\)|\*([^*\n]+)\*|_([^_\n]+)_)/g;
 const nodes:ReactNode[]=[];let end=0;let match:RegExpExecArray|null;
 while((match=expression.exec(text))){nodes.push(text.slice(end,match.index));const key=match.index;
  if(match[2]||match[3])nodes.push(<strong key={key} className="font-semibold text-foreground">{inline(match[2]||match[3],depth+1)}</strong>);
  else if(match[4])nodes.push(<del key={key}>{inline(match[4],depth+1)}</del>);
  else if(match[5])nodes.push(<code key={key} className="rounded bg-primary/5 px-1.5 py-0.5 font-mono text-[0.9em]">{match[5]}</code>);
  else if(match[6]){const href=match[7];const allowed=/^(https?:\/\/|mailto:)/i.test(href)||(/^\/(?!\/)/.test(href)&&!href.includes(String.fromCharCode(92)));nodes.push(allowed?<a key={key} href={href} target={href.startsWith('/')?undefined:'_blank'} rel="noopener noreferrer" className="font-medium text-primary underline decoration-primary/30 underline-offset-4">{inline(match[6],depth+1)}</a>:<Fragment key={key}>{match[6]}</Fragment>);}
  else nodes.push(<em key={key}>{inline(match[8]||match[9],depth+1)}</em>);
  end=expression.lastIndex;
 }
 nodes.push(text.slice(end));return nodes;
}
export function AnnouncementContent({body}:{body:string}) {
 const lines=body.replace(/\r\n?/g,'\n').split('\n');const blocks:ReactNode[]=[];let i=0;
 while(i<lines.length){const line=lines[i];if(!line.trim()){i++;continue;}const key=i;
  if(line.startsWith('```')){const code:string[]=[];i++;while(i<lines.length&&!lines[i].startsWith('```'))code.push(lines[i++]);i++;blocks.push(<pre key={key} className="overflow-x-auto rounded-lg border border-border bg-muted/30 p-4 font-mono text-xs"><code>{code.join('\n')}</code></pre>);continue;}
  const heading=line.match(/^(#{1,3})\s+(.+)$/);if(heading){const Tag=heading[1].length===1?'h2':heading[1].length===2?'h3':'h4';blocks.push(<Tag key={key} className={`${heading[1].length===1?'text-xl':'text-base'} font-semibold tracking-tight text-primary`}>{inline(heading[2])}</Tag>);i++;continue;}
  if(/^\s*(---+|\*\*\*+)\s*$/.test(line)){blocks.push(<hr key={key} className="border-border"/>);i++;continue;}
  if(/^\s*>\s?/.test(line)){const quote:string[]=[];while(i<lines.length&&/^\s*>/.test(lines[i]))quote.push(lines[i++].replace(/^\s*>\s?/,''));blocks.push(<blockquote key={key} className="border-l-2 border-brand-500 bg-brand-500/10 px-4 py-3 text-muted-foreground">{quote.map((value,index)=><div key={index}>{inline(value)}</div>)}</blockquote>);continue;}
  const list=line.match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/);if(list){const ordered=!!list[2];const items:ReactNode[]=[];while(i<lines.length){const item=lines[i].match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/);if(!item||!!item[2]!==ordered)break;items.push(<li key={i} className="pl-1">{inline(item[3])}</li>);i++;}blocks.push(ordered?<ol key={key} start={Number(list[2])} className="list-decimal space-y-1.5 pl-5">{items}</ol>:<ul key={key} className="list-disc space-y-1.5 pl-5">{items}</ul>);continue;}
  const paragraph:string[]=[];while(i<lines.length&&lines[i].trim()&&(paragraph.length===0||!/^\s*(#{1,3}\s|>|[-*+]\s|\d+\.\s|```|---+$)/.test(lines[i])))paragraph.push(lines[i++]);blocks.push(<p key={key}>{paragraph.map((value,index)=><Fragment key={index}>{index>0&&<br/>}{inline(value)}</Fragment>)}</p>);
 }
 return <article className="space-y-4 break-words text-[13px] leading-7 text-foreground/90 [&_a]:break-all">{blocks}</article>;
}
