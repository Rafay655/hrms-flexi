import { redirect } from "next/navigation";

export default function SelfApplicationRedirect() {
  redirect("/loan-hub/my-loans");
}
