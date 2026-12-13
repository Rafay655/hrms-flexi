import { redirect } from "next/navigation";

/** A breadcrumb parent of a bundle application had no page of its own and gave a 404; outstanding bundles lists the applications. */
export default function Page() {
  redirect("/ams/bundles/outstanding");
}
