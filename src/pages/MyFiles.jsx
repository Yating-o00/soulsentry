import React from "react";
import { useAuth } from "@/lib/AuthContext";
import FileLibrary from "@/components/files/FileLibrary";

export default function MyFiles() {
  const { user } = useAuth();
  return user?.id ? <FileLibrary key={user.id} /> : null;
}
