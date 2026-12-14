import {redirect} from "next/navigation";
export default async function Page({searchParams}:{searchParams:Promise<{asset?:string}>}){const {asset}=await searchParams;redirect(`/ams/maintenance?create=1${asset?`&asset=${encodeURIComponent(asset)}`:""}`);return null;}
