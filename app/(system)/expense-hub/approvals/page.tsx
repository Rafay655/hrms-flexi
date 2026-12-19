import { redirect } from "next/navigation";

export default function ApprovalsRedirect() {
  redirect("/expense-hub/claims");
}
