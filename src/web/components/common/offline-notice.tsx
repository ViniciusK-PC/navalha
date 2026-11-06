"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** Avisa quando a conexão cai e quando volta. */
export function OfflineNotice() {
  useEffect(() => {
    const offline = () => toast.error("Você está sem conexão", { id: "offline", duration: Infinity });
    const online = () => {
      toast.dismiss("offline");
      toast.success("Conexão restabelecida");
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  return null;
}
