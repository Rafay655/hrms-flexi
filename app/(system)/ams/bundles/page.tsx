import { redirect } from "next/navigation";

/** A breadcrumb parent for the bundle screens had no page of its own and gave a 404; outstanding bundles is the working screen. */
export default function Page() {
  redirect("/ams/bundles/outstanding");
}
