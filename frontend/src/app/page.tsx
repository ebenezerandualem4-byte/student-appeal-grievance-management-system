import { redirect } from "next/navigation";

// TODO: once auth exists, redirect to /login or the role's dashboard.
export default function Home() {
  redirect("/dashboard");
}