import type { Metadata } from "next";
import AuthForm from "../AuthForm";

export const metadata: Metadata = {
  title: "Daftar — Sealed",
};

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
