import { redirect } from "next/navigation";
import { officerCount } from "@/lib/auth";
import { currentOfficer } from "@/lib/session";
import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await currentOfficer()) redirect("/");
  const count = await officerCount();
  const setup = count === 0;
  return (
    <div className="mx-auto grid min-h-screen max-w-lg place-items-center px-4 py-10">
      <div className="card w-full p-6 sm:p-8">
        <p className="text-xs uppercase tracking-[0.16em] text-forest">Working file</p>
        <h1 className="mt-2 font-serif text-4xl text-forest-deep">Complaints Desk</h1>
        <p className="mt-3 text-sm leading-6 text-ink/75">
          {setup
            ? "On this first visit, enter the setup code, your email, and a password you choose. After that, this screen only accepts that sign-in. You can add a colleague from Settings."
            : "Sign in with the desk email and password. This is not the government portal."}
        </p>
        <div className="mt-6">
          <LoginForm mode={setup ? "setup" : "login"} />
        </div>
      </div>
    </div>
  );
}
