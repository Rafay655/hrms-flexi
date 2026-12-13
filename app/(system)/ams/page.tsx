import { redirect } from "next/navigation";

/** The breadcrumb's "Ams" link points here; the module's front door is the dashboard. */
export default function Page() {
  redirect("/ams/dashboard");
}
