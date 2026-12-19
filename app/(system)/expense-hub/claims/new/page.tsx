import { redirect } from "next/navigation";

export default function NewRequestRedirect() {
  redirect("/expense-hub/claims");
}
