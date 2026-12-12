"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ADMIN_UID = "57cf9367-a6ad-4578-a1de-ded40646d8c2";

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (pathname === "/admin/login") {
      setChecking(false);
      return;
    }

    let active = true;

    async function checkAdmin() {
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user || data.user.id !== ADMIN_UID) {
        if (data.user) {
          await supabase.auth.signOut();
        }

        router.replace("/admin/login");
        return;
      }

      setChecking(false);
    }

    checkAdmin();

    return () => {
      active = false;
    };
  }, [pathname, router]);

  if (pathname !== "/admin/login" && checking) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#080808",
          color: "#D6AD55",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontFamily: "Arial, sans-serif",
        }}
      >
        管理者権限を確認しています...
      </main>
    );
  }

  return <>{children}</>;
}